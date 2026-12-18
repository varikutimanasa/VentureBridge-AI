# Phase 1 to 4 backend flows. Starts uvicorn itself, runs every case, stops the server.
# Usage: powershell -ExecutionPolicy Bypass -File backend/scripts/smoke_flows.ps1
# Results: .agents/logs/phase4-backend-flows.log. Exit code 0 only when every case is OK.
$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
$root = 'c:/Users/naveen.babu.jupalli/bec'
$py = "$root/backend/.venv/Scripts/python.exe"
$logs = "$root/.agents/logs"
$out = "$logs/phase4-backend-flows.log"
$port = 8000
$base = "http://127.0.0.1:$port/api"
$H = @{ 'X-Requested-With' = 'VentureBridge' }
"Phase 1 to 4 backend flows $(Get-Date -Format s)" | Out-File $out -Encoding utf8
$script:fail = 0
function Log($s) { $s | Out-File $out -Append -Encoding utf8 }
function Case($name, [bool]$ok, $detail = '') {
  if ($ok) { Log "OK   $name" } else { Log "FAIL $name $detail"; $script:fail++ }
}

# Raw call returning status, headers, body text and parsed json. Never throws.
function Call($method, $path, $session, $body = $null, $headers = $H, $raw = $false) {
  $p = @{ Uri = "$base$path"; Method = $method; Headers = $headers; UseBasicParsing = $true; WebSession = $session; ErrorAction = 'Stop' }
  if ($null -ne $body) { $p.Body = ($body | ConvertTo-Json -Depth 10); $p.ContentType = 'application/json' }
  try { $r = Invoke-WebRequest @p } catch {
    $r = $_.Exception.Response
    if ($null -eq $r) { return @{ Status = 0; Json = $null; Text = $_.Exception.Message; Headers = @{}; Bytes = $null } }
    $text = ''
    if ($_.ErrorDetails -and $_.ErrorDetails.Message) { $text = $_.ErrorDetails.Message }
    else { try { $sr = New-Object IO.StreamReader($r.GetResponseStream()); $text = $sr.ReadToEnd() } catch {} }
    $j = $null; try { $j = $text | ConvertFrom-Json } catch {}
    return @{ Status = [int]$r.StatusCode; Json = $j; Text = $text; Headers = $r.Headers; Bytes = $null }
  }
  $j = $null
  if (-not $raw) { try { $j = $r.Content | ConvertFrom-Json } catch {} }
  return @{ Status = [int]$r.StatusCode; Json = $j; Text = $(if ($raw) { '' } else { $r.Content }); Headers = $r.Headers; Bytes = $r.RawContentStream }
}
function NewSession { New-Object Microsoft.PowerShell.Commands.WebRequestSession }
function Code($r) { if ($r.Json -and $r.Json.error) { $r.Json.error.code } else { '' } }

# ---- start server ----
# The AI limit is high for the main flows (the six Phase 2 kinds plus regeneration need many calls) and the
# server is restarted with AI_RATE_LIMIT_PER_MIN=2 for the final 429 case. A restart also resets the in-process limiters.
function Start-Api([int]$aiLimit) {
  $env:AI_RATE_LIMIT_PER_MIN = "$aiLimit"
  $p = Start-Process $py -ArgumentList '-m','uvicorn','app.main:app','--host','127.0.0.1','--port',"$port",'--no-proxy-headers' -WorkingDirectory "$root/backend" `
    -RedirectStandardOutput "$logs/uvicorn.out" -RedirectStandardError "$logs/uvicorn.err" -PassThru -NoNewWindow
  $p.Id | Out-File "$logs/uvicorn.pid"
  $script:health = $null
  for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Seconds 2
    try { $script:health = Invoke-RestMethod "$base/health" -TimeoutSec 5; break } catch {}
  }
  if ($null -eq $script:health) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue; return $null }
  return $p
}
function Get-PdfInfo($path, $session) {
  $r = Call 'GET' $path $session $null $H $true
  $bytes = $null
  if ($r.Bytes) { $ms = New-Object IO.MemoryStream; $r.Bytes.Position = 0; $r.Bytes.CopyTo($ms); $bytes = $ms.ToArray() }
  $magic = if ($bytes -and $bytes.Length -ge 4) { [Text.Encoding]::ASCII.GetString($bytes, 0, 4) } else { '' }
  $file = "$logs/flow-$([guid]::NewGuid().ToString('N')).pdf"
  $text = ''
  if ($bytes) {
    [IO.File]::WriteAllBytes($file, $bytes)
    $text = (& $py "$root/backend/scripts/pdf_text.py" $file) -join "`n"
    Remove-Item $file -ErrorAction SilentlyContinue
  }
  return @{ Status = $r.Status; Ct = "$($r.Headers['Content-Type'])"; Magic = $magic; Text = $text }
}
$srv = Start-Api 100
if ($null -eq $srv) { Log 'FAIL server did not start'; exit 1 }

try {
  $stamp = Get-Date -Format 'yyyyMMddHHmmss'
  $pw = 'Passw0rd-Flow1'
  $fEmail = "flow.founder.$stamp@example.com"
  $iEmail = "flow.investor.$stamp@example.com"

  # health
  Case 'health: ai_mode mock' ($health.ai_mode -eq 'mock') "got $($health.ai_mode)"
  Case 'health: password_reset backend_log' ($health.password_reset -eq 'backend_log') "got $($health.password_reset)"
  Case 'health: db true' ($health.db -eq $true)

  # CSRF / origin
  $s0 = NewSession
  $r = Call 'POST' '/auth/login' $s0 @{ email = $fEmail; password = $pw } @{}
  Case 'csrf: missing X-Requested-With rejected' ($r.Status -eq 403 -and (Code $r) -eq 'CSRF_REJECTED') "status $($r.Status)"
  $r = Call 'POST' '/auth/login' $s0 @{ email = $fEmail; password = $pw } @{ 'X-Requested-With' = 'VentureBridge'; 'Origin' = 'http://evil.example' }
  Case 'csrf: foreign Origin rejected' ($r.Status -eq 403 -and (Code $r) -eq 'CSRF_REJECTED') "status $($r.Status)"

  # register / me
  $fs = NewSession
  $r = Call 'POST' '/auth/register' $fs @{ email = $fEmail; password = $pw; full_name = 'Flow Founder'; role = 'entrepreneur' }
  Case 'register entrepreneur 201' ($r.Status -eq 201) "status $($r.Status) $($r.Text)"
  $r = Call 'POST' '/auth/register' $fs @{ email = $fEmail; password = $pw; full_name = 'Flow Founder'; role = 'entrepreneur' }
  Case 'register duplicate 409 EMAIL_TAKEN' ($r.Status -eq 409 -and (Code $r) -eq 'EMAIL_TAKEN')
  $r = Call 'GET' '/auth/me' $fs
  Case 'me: entrepreneur, has_profile false' ($r.Status -eq 200 -and $r.Json.role -eq 'entrepreneur' -and $r.Json.has_profile -eq $false)

  $is = NewSession
  $r = Call 'POST' '/auth/register' $is @{ email = $iEmail; password = $pw; full_name = 'Flow Investor'; role = 'investor' }
  Case 'register investor 201' ($r.Status -eq 201)
  $r = Call 'GET' '/auth/me' $is
  Case 'me: investor has_profile false' ($r.Status -eq 200 -and $r.Json.has_profile -eq $false)

  # login / refresh rotation / reuse
  $ls = NewSession
  $r = Call 'POST' '/auth/login' $ls @{ email = $fEmail; password = 'Wrong-Passw0rd' }
  Case 'login wrong password 401' ($r.Status -eq 401)
  $r = Call 'POST' '/auth/login' $ls @{ email = $fEmail; password = $pw }
  Case 'login 200' ($r.Status -eq 200)
  $cookies = $ls.Cookies.GetCookies([Uri]'http://127.0.0.1:8000/api/auth')
  $oldRefresh = ($cookies | Where-Object { $_.Name -eq 'vb_refresh' }).Value
  $r = Call 'POST' '/auth/refresh' $ls
  Case 'refresh rotation 200' ($r.Status -eq 200)
  $cookies = $ls.Cookies.GetCookies([Uri]'http://127.0.0.1:8000/api/auth')
  $newRefresh = ($cookies | Where-Object { $_.Name -eq 'vb_refresh' }).Value
  Case 'refresh token rotated' ($oldRefresh -ne $newRefresh -and $newRefresh)
  # replay the rotated (old) token from a fresh session
  $rs = NewSession
  $rs.Cookies.Add((New-Object System.Net.Cookie('vb_refresh', $oldRefresh, '/api/auth', '127.0.0.1')))
  $r = Call 'POST' '/auth/refresh' $rs
  Case 'reuse of rotated token -> 401 TOKEN_REUSE' ($r.Status -eq 401 -and (Code $r) -eq 'TOKEN_REUSE') "status $($r.Status) $(Code $r)"
  $r = Call 'POST' '/auth/refresh' $ls
  Case 'newest token also 401 after reuse' ($r.Status -eq 401)
  # logout
  $os = NewSession
  $r = Call 'POST' '/auth/login' $os @{ email = $fEmail; password = $pw }
  $r = Call 'POST' '/auth/logout' $os
  Case 'logout 204' ($r.Status -eq 204)
  $r = Call 'POST' '/auth/refresh' $os
  Case 'refresh after logout 401' ($r.Status -eq 401)

  # profile patch / me patch
  $r = Call 'PATCH' '/auth/me' $fs @{ full_name = 'Flow Founder Renamed' }
  Case 'PATCH /auth/me' ($r.Status -eq 200 -and $r.Json.full_name -eq 'Flow Founder Renamed')
  $r = Call 'PATCH' '/entrepreneurs/me' $fs @{ headline = 'Example headline' }
  Case 'PATCH /entrepreneurs/me upsert' ($r.Status -eq 200 -and $r.Json.headline -eq 'Example headline')
  $r = Call 'PATCH' '/entrepreneurs/me' $fs @{}
  Case 'PATCH /entrepreneurs/me empty body 422' ($r.Status -eq 422)
  $r = Call 'GET' '/auth/me' $fs
  Case 'me: has_profile true after profile PATCH' ($r.Json.has_profile -eq $true)

  # role 403
  $startup = @{
    name = "Flow Startup $stamp"; idea = 'A platform that connects small farmers with neighbourhood stores for fresher produce.'
    industry = 'agriculture'; target_audience = 'Neighbourhood grocery stores and urban households'; location = 'Hyderabad'
    business_model = 'b2b2c'; stage = 'mvp'; problem = 'Farmers lose margin to intermediaries and stores get old produce.'
    solution = 'A mobile ordering app with same-day delivery from named farms.'; unique_value_proposition = 'Same-day produce with transparent pricing.'
    revenue_model = 'A small commission on every order.'; budget_inr = 500000; funding_needed_inr = 1500000; team_size = 3
    launch_timeline = '3_to_6_months'; available_resources = 'One partner farm'; evidence_notes = 'Short pilot with a few stores.'
  }
  $r = Call 'POST' '/startups' $is $startup
  Case 'role 403: investor POST /startups' ($r.Status -eq 403 -and (Code $r) -eq 'FORBIDDEN_ROLE') "status $($r.Status)"

  # validation 422
  $bad = $startup.Clone(); $bad.idea = 'too short'; $bad.budget_inr = 5
  $r = Call 'POST' '/startups' $fs $bad
  Case 'startup validation 422 with details' ($r.Status -eq 422 -and (Code $r) -eq 'VALIDATION_ERROR' -and $r.Json.error.details.Count -ge 2)
  $extra = $startup.Clone(); $extra.owner_id = 'x'
  $r = Call 'POST' '/startups' $fs $extra
  Case 'startup unknown field 422' ($r.Status -eq 422)

  # drafts
  $r = Call 'GET' '/startup-drafts/current' $fs
  Case 'draft: none initially' ($r.Status -eq 200 -and $null -eq $r.Json.draft)
  $r = Call 'PUT' '/startup-drafts/current' $fs @{ step = 2; data = @{ name = 'Draft Name'; idea = 'partial idea'; budget_inr = '5,00,000' } }
  Case 'draft: save' ($r.Status -eq 200 -and $r.Json.draft.step -eq 2)
  $r = Call 'GET' '/startup-drafts/current' $fs
  Case 'draft: restore' ($r.Status -eq 200 -and $r.Json.draft.data.name -eq 'Draft Name' -and $r.Json.draft.step -eq 2)
  $r = Call 'PUT' '/startup-drafts/current' $fs @{ step = 2; data = @{ bogus = 'x' } }
  Case 'draft: unknown key 422' ($r.Status -eq 422)
  $r = Call 'PUT' '/startup-drafts/current' $fs @{ step = 9; data = @{} }
  Case 'draft: step out of range 422' ($r.Status -eq 422)
  $r = Call 'DELETE' '/startup-drafts/current' $fs
  Case 'draft: delete 204' ($r.Status -eq 204)
  $r = Call 'DELETE' '/startup-drafts/current' $fs
  Case 'draft: delete idempotent 204' ($r.Status -eq 204)
  $r = Call 'PUT' '/startup-drafts/current' $fs @{ step = 4; data = @{ name = 'Again' } }
  $r = Call 'POST' '/startups' $fs $startup
  Case 'create startup 201' ($r.Status -eq 201) "status $($r.Status) $($r.Text)"
  $sid = $r.Json.id
  $r = Call 'GET' '/startup-drafts/current' $fs
  Case 'draft: deleted when startup created' ($r.Status -eq 200 -and $null -eq $r.Json.draft)
  $r = Call 'POST' '/startups' $fs $startup
  Case 'duplicate name 409' ($r.Status -eq 409)

  # list / search / patch
  $r = Call 'GET' "/startups?q=flow%20startup" $fs
  Case 'list with q' ($r.Status -eq 200 -and $r.Json.total -ge 1)
  $r = Call 'GET' "/search?q=flow" $fs
  Case 'search own startups' ($r.Status -eq 200 -and $r.Json.startups.Count -ge 1)
  $r = Call 'GET' "/search?q=flow" $is
  Case 'search investor -> empty' ($r.Status -eq 200 -and $r.Json.startups.Count -eq 0)
  $r = Call 'PATCH' "/startups/$sid" $fs @{}
  Case 'PATCH startup empty body 422' ($r.Status -eq 422)

  # ownership 404
  $r = Call 'GET' "/startups/$sid" $is
  Case 'ownership: investor GET startup -> 403 role' ($r.Status -eq 403)
  $f2 = NewSession
  $f2Email = "flow.founder2.$stamp@example.com"
  $r = Call 'POST' '/auth/register' $f2 @{ email = $f2Email; password = $pw; full_name = 'Other Founder'; role = 'entrepreneur' }
  $r = Call 'GET' "/startups/$sid" $f2
  Case 'ownership: other entrepreneur GET -> 404' ($r.Status -eq 404 -and (Code $r) -eq 'NOT_FOUND')
  $r = Call 'POST' "/startups/$sid/ai/validation" $f2
  Case 'ownership: other entrepreneur generate -> 404' ($r.Status -eq 404)
  $r = Call 'GET' "/startups/$sid/reports/validation.pdf" $f2 $null $H $true
  Case 'ownership: other entrepreneur pdf -> 404' ($r.Status -eq 404)
  $r = Call 'DELETE' "/startups/$sid" $f2
  Case 'ownership: other entrepreneur DELETE -> 404' ($r.Status -eq 404)

  # validation report before generation
  $r = Call 'GET' "/startups/$sid/ai/validation" $fs
  Case 'report before generate -> 409 NOT_GENERATED' ($r.Status -eq 409 -and (Code $r) -eq 'NOT_GENERATED')
  $r = Call 'GET' "/startups/$sid/reports/validation.pdf" $fs $null $H $true
  Case 'pdf before generate -> 409' ($r.Status -eq 409)

  # kind guard (does not use the AI budget of validation)
  $r = Call 'POST' "/startups/$sid/ai/bogus" $fs
  Case '/ai/bogus -> 404 for an unknown kind' ($r.Status -eq 404 -and (Code $r) -eq 'NOT_FOUND') "status $($r.Status)"

  # generation (call 1 of 2 allowed per minute)
  $r = Call 'POST' "/startups/$sid/ai/validation" $fs
  $ok = ($r.Status -eq 200 -and $r.Json.is_mock -eq $true -and $r.Json.kind -eq 'validation')
  Case 'generate validation (mock) 200' $ok "status $($r.Status) $($r.Text)"
  if ($ok) {
    $sc = $r.Json.content.scores.PSObject.Properties.Name
    Case 'validation has 8 categories' ($sc.Count -eq 8)
    Case 'validation overall 0..100, not stale' ($r.Json.overall_score -ge 0 -and $r.Json.overall_score -le 100 -and $r.Json.is_stale -eq $false)
    Case 'validation evidence_level low|medium' ($r.Json.evidence_level -in @('low','medium'))
    Case 'validation methodology weights sum 100' ((($r.Json.methodology.weights.PSObject.Properties.Value | Measure-Object -Sum).Sum) -eq 100)
  }
  $r = Call 'GET' "/startups/$sid/ai/validation" $fs
  Case 'GET stored validation 200' ($r.Status -eq 200)
  $r = Call 'GET' "/startups/$sid/reports/validation.pdf" $fs $null $H $true
  $ct = "$($r.Headers['Content-Type'])"
  $bytes = $null
  if ($r.Bytes) { $ms = New-Object IO.MemoryStream; $r.Bytes.Position = 0; $r.Bytes.CopyTo($ms); $bytes = $ms.ToArray() }
  $magic = if ($bytes -and $bytes.Length -ge 4) { [Text.Encoding]::ASCII.GetString($bytes, 0, 4) } else { '' }
  Case 'pdf 200 application/pdf' ($r.Status -eq 200 -and $ct -like 'application/pdf*') "status $($r.Status) ct $ct"
  Case 'pdf body starts with %PDF' ($magic -eq '%PDF') "magic '$magic'"

  # staleness after an edit
  $r = Call 'PATCH' "/startups/$sid" $fs @{ location = 'Bengaluru' }
  Case 'PATCH tracked field 200' ($r.Status -eq 200 -and $r.Json.input_version -eq 2 -and $r.Json.reports.validation.is_stale -eq $true) "$($r.Text)"
  $r = Call 'PATCH' "/startups/$sid" $fs @{ name = "Flow Startup Renamed $stamp" }
  Case 'PATCH untracked field keeps version' ($r.Status -eq 200 -and $r.Json.input_version -eq 2)

  # dashboard
  $r = Call 'GET' '/dashboard' $fs
  Case 'dashboard entrepreneur aggregate' ($r.Status -eq 200 -and $r.Json.metrics.total_ideas -ge 1 -and $r.Json.metrics.validated_ideas -ge 1 -and $r.Json.metrics.investor_connections -eq 0 -and $r.Json.metrics.mentorship_sessions -eq 0 -and $r.Json.progress[0].milestones_total -eq 8 -and $r.Json.progress[0].milestones_done -eq 0 -and $r.Json.stale_count -ge 1) "$($r.Text)"
  $r = Call 'GET' '/dashboard' $is
  Case 'dashboard investor is real data (Phase 3)' ($r.Status -eq 200 -and $r.Json.role -eq 'investor' -and $r.Json.available -eq $true -and $r.Json.saved_count -eq 0)

  $r = Call 'POST' "/startups/$sid/ai/validation" $fs
  Case 'regenerate validation 200' ($r.Status -eq 200) "status $($r.Status)"

  # ================= Phase 2: strategy tools =================
  $r = Call 'GET' "/startups/$sid/ai/swot" $fs
  Case 'swot before generate -> 409 NOT_GENERATED' ($r.Status -eq 409 -and (Code $r) -eq 'NOT_GENERATED')
  $r = Call 'PATCH' "/startups/$sid/marketing/tasks/w1t1" $fs @{ completed = $true }
  Case 'marketing task before generate -> 409 NOT_GENERATED' ($r.Status -eq 409 -and (Code $r) -eq 'NOT_GENERATED')
  $r = Call 'PATCH' "/startups/$sid/business-plan" $fs @{ sections = @{ executive_summary = 'x' } }
  Case 'plan edit before generate -> 409 NOT_GENERATED' ($r.Status -eq 409 -and (Code $r) -eq 'NOT_GENERATED')

  # six kinds in mock mode (cost before the plan so the plan context carries the cost totals), then GET stored output
  $kinds = 'swot','market','competitors','marketing','cost','business_plan'
  $gen = @{}
  foreach ($k in $kinds) {
    $r = Call 'POST' "/startups/$sid/ai/$k" $fs
    Case "generate $k (mock) 200" ($r.Status -eq 200 -and $r.Json.kind -eq $k -and $r.Json.is_mock -eq $true -and $r.Json.source -eq 'mock' -and $r.Json.is_stale -eq $false) "status $($r.Status) $($r.Text)"
    $gen[$k] = $r.Json
    $g = Call 'GET' "/startups/$sid/ai/$k" $fs
    Case "GET stored $k returns the stored output" ($g.Status -eq 200 -and $g.Json.kind -eq $k -and $g.Json.generated_at -eq $r.Json.generated_at) "status $($g.Status)"
  }
  Case 'swot: four quadrants and explanation' ($gen.swot.content.strengths.Count -ge 3 -and $gen.swot.content.threats.Count -ge 3 -and $gen.swot.content.explanation.opportunities)
  Case 'market: server fields (sources empty, note, disclaimer)' ($gen.market.content.sources.Count -eq 0 -and "$($gen.market.content.sources_note)" -match 'No external sources were consulted' -and $gen.market.content.disclaimer)
  Case 'market: sizing statuses are valid' (($gen.market.content.tam.status -in @('ai_estimate','insufficient_information')) -and ($null -ne $gen.market.content.tam.value_inr -or $gen.market.content.tam.status -eq 'insufficient_information'))
  Case 'competitors: verification notice' ("$($gen.competitors.content.verification_notice)" -match 'requires verification' -and $gen.competitors.content.competitors.Count -ge 3)
  Case 'marketing: four weeks, task ids w1t1.., no completions' ($gen.marketing.content.action_plan_30d.Count -eq 4 -and $gen.marketing.content.action_plan_30d[0].tasks[0].id -eq 'w1t1' -and @($gen.marketing.completed_task_ids).Count -eq 0)
  $c = $gen.cost.content
  Case 'cost: server totals and budget gap' ($c.total_year1 -eq ($c.total_one_time + $c.total_monthly_year1) -and $c.budget_gap_inr -eq ($c.total_year1 - 500000))
  $planKeys = 'executive_summary','problem_statement','proposed_solution','market_opportunity','target_customers','competitor_analysis','revenue_model','marketing_strategy','operational_plan','financial_assumptions','funding_requirements','risk_analysis','growth_roadmap'
  $missingKeys = @($planKeys | Where-Object { -not $gen.business_plan.content.$_ })
  Case 'business plan: 13 text sections and Y1-Y3 projection' ($missingKeys.Count -eq 0 -and $gen.business_plan.content.financial_projection.Count -eq 3 -and $gen.business_plan.content.financial_projection[2].period -eq 'Y3')
  $fa = "$($gen.business_plan.content.financial_assumptions)"
  Case 'business plan context carries the cost totals' ($fa -match 'cost estimate' -and $fa -match 'first-year total') "financial_assumptions: $fa"
  Case 'business plan: no edits yet' (@($gen.business_plan.edited_sections.PSObject.Properties).Count -eq 0)

  # six PDFs
  foreach ($k in $kinds) {
    $pi = Get-PdfInfo "/startups/$sid/reports/$k.pdf" $fs
    Case "pdf $k 200 application/pdf starting %PDF" ($pi.Status -eq 200 -and $pi.Ct -like 'application/pdf*' -and $pi.Magic -eq '%PDF') "status $($pi.Status) ct $($pi.Ct) magic '$($pi.Magic)'"
  }
  $pi = Get-PdfInfo "/startups/$sid/reports/competitors.pdf" $fs
  Case 'competitors pdf carries the verification notice and the AI label' ($pi.Text -match 'Competitor research requires verification' -and $pi.Text -match 'not verified market data') "text: $($pi.Text.Length) chars"

  # marketing task toggle persists
  $r = Call 'PATCH' "/startups/$sid/marketing/tasks/nope" $fs @{ completed = $true }
  Case 'marketing unknown task id -> 404' ($r.Status -eq 404)
  $r = Call 'PATCH' "/startups/$sid/marketing/tasks/w1t1" $fs @{ completed = $true }
  Case 'marketing task toggle on' ($r.Status -eq 200 -and (@($r.Json.completed_task_ids) -contains 'w1t1'))
  $r = Call 'PATCH' "/startups/$sid/marketing/tasks/w2t2" $fs @{ completed = $true }
  $g = Call 'GET' "/startups/$sid/ai/marketing" $fs
  Case 'marketing completion persists across GET' ($g.Status -eq 200 -and (@($g.Json.completed_task_ids) -contains 'w1t1') -and (@($g.Json.completed_task_ids) -contains 'w2t2'))
  $pi = Get-PdfInfo "/startups/$sid/reports/marketing.pdf" $fs
  Case 'marketing pdf shows completion marks' ($pi.Text -match '\[x\] ' -and $pi.Text -match 'Completed 2 of 12 tasks')
  $r = Call 'PATCH' "/startups/$sid/marketing/tasks/w1t1" $fs @{ completed = $false }
  Case 'marketing task toggle off' ($r.Status -eq 200 -and -not (@($r.Json.completed_task_ids) -contains 'w1t1') -and (@($r.Json.completed_task_ids) -contains 'w2t2'))
  $r = Call 'PATCH' "/startups/$sid/marketing/tasks/w1t1" $f2 @{ completed = $true }
  Case 'marketing toggle by another entrepreneur -> 404' ($r.Status -eq 404)
  $r = Call 'PATCH' "/startups/$sid/marketing/tasks/w1t1" $fs @{ completed = $true; extra = 1 }
  Case 'marketing toggle unknown body field -> 422' ($r.Status -eq 422)

  # business plan edits: validation, effective text, PDF, regenerate guard, discard
  $r = Call 'PATCH' "/startups/$sid/business-plan" $fs @{ sections = @{} }
  Case 'plan edit empty sections -> 422' ($r.Status -eq 422)
  $r = Call 'PATCH' "/startups/$sid/business-plan" $fs @{ sections = @{ not_a_key = 'x' } }
  Case 'plan edit unknown key -> 422' ($r.Status -eq 422)
  $r = Call 'PATCH' "/startups/$sid/business-plan" $fs @{ sections = @{ executive_summary = ('a' * 4001) } }
  Case 'plan edit over 4000 chars -> 422' ($r.Status -eq 422)
  $r = Call 'PATCH' "/startups/$sid/business-plan" $f2 @{ sections = @{ executive_summary = 'x' } }
  Case 'plan edit by another entrepreneur -> 404' ($r.Status -eq 404)
  $editText = 'Edited by the smoke flow: founder wording for the summary.'
  $r = Call 'PATCH' "/startups/$sid/business-plan" $fs @{ sections = @{ executive_summary = $editText } }
  Case 'plan edit 200 with edited_sections and edited_at' ($r.Status -eq 200 -and $r.Json.edited_sections.executive_summary -eq $editText -and $r.Json.edited_at) "status $($r.Status) $($r.Text)"
  $g = Call 'GET' "/startups/$sid/ai/business_plan" $fs
  $effective = if ($g.Json.edited_sections.executive_summary) { $g.Json.edited_sections.executive_summary } else { $g.Json.content.executive_summary }
  Case 'plan effective text is the edit; AI text is untouched' ($effective -eq $editText -and $g.Json.content.executive_summary -ne $editText)
  $pi = Get-PdfInfo "/startups/$sid/reports/business_plan.pdf" $fs
  Case 'plan pdf uses the edited text' ($pi.Status -eq 200 -and $pi.Text -match 'Edited by the smoke flow' -and -not ($pi.Text -match 'demo-quality AI output'))
  $r = Call 'POST' "/startups/$sid/ai/business_plan" $fs
  Case 'regenerate over edits without confirm -> 409 CONFLICT' ($r.Status -eq 409 -and (Code $r) -eq 'CONFLICT') "status $($r.Status)"
  $g = Call 'GET' "/startups/$sid/ai/business_plan" $fs
  Case 'edits survive the refused regeneration' ($g.Json.edited_sections.executive_summary -eq $editText)
  $r = Call 'DELETE' "/startups/$sid/business-plan/edits" $fs
  Case 'discard edits restores the AI text' ($r.Status -eq 200 -and @($r.Json.edited_sections.PSObject.Properties).Count -eq 0 -and $null -eq $r.Json.edited_at)
  $r = Call 'PATCH' "/startups/$sid/business-plan" $fs @{ sections = @{ risk_analysis = 'Second edit.' } }
  $r = Call 'POST' "/startups/$sid/ai/business_plan?confirm_overwrite=true" $fs
  Case 'regenerate with confirm_overwrite=true 200 and clears edits' ($r.Status -eq 200 -and @($r.Json.edited_sections.PSObject.Properties).Count -eq 0 -and $null -eq $r.Json.edited_at) "status $($r.Status)"
  $r = Call 'POST' "/startups/$sid/ai/business_plan" $fs
  Case 'regenerate without edits needs no confirm' ($r.Status -eq 200)
  # marketing regenerate resets completion marks
  $r = Call 'POST' "/startups/$sid/ai/marketing" $fs
  Case 'marketing regenerate resets completed_task_ids' ($r.Status -eq 200 -and @($r.Json.completed_task_ids).Count -eq 0)

  # staleness: editing a startup marks every report stale
  $r = Call 'PATCH' "/startups/$sid" $fs @{ location = 'Chennai' }
  $stale = $true
  foreach ($k in 'validation','swot','market','competitors','marketing','business_plan','cost') { if ($r.Json.reports.$k.is_stale -ne $true) { $stale = $false } }
  Case 'editing a startup sets is_stale on all seven kinds' ($r.Status -eq 200 -and $stale) "$($r.Text)"
  $g = Call 'GET' "/startups/$sid/ai/swot" $fs
  Case 'stale report stays readable with is_stale true' ($g.Status -eq 200 -and $g.Json.is_stale -eq $true)
  $r = Call 'GET' '/dashboard' $fs
  $d7 = Call 'GET' "/startups/$sid" $fs
  Case 'seven generated kinds; dashboard progress is roadmap progress (Phase 4)' ($r.Status -eq 200 -and @($d7.Json.reports.PSObject.Properties).Count -eq 7 -and $r.Json.progress[0].milestones_total -eq 8 -and $r.Json.progress[0].milestones_done -eq 0)
  $r = Call 'GET' "/startups/$sid" $f2
  Case 'ownership: other entrepreneur cannot see the reports' ($r.Status -eq 404)
  foreach ($k in $kinds) {
    $r = Call 'GET' "/startups/$sid/ai/$k" $f2
    if ($r.Status -ne 404) { Case "ownership: other entrepreneur GET $k -> 404" $false "status $($r.Status)" }
  }

  # ================= Phase 3: investors, mentors, sharing, connections, mentorships, sessions, messages =================
  function Names($o) { if ($null -eq $o) { '' } else { (($o.PSObject.Properties.Name | Sort-Object) -join ',') } }
  function Types($r) { @($r.Json.items | ForEach-Object { $_.type }) }
  function Iso($dt) { $dt.ToUniversalTime().ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", [Globalization.CultureInfo]::InvariantCulture) }
  $uq = [uri]::EscapeDataString("Renamed $stamp")
  $mEmail = "flow.mentor.$stamp@example.com"
  $ms = NewSession; $m2 = NewSession; $i2 = NewSession
  Start-Sleep -Seconds 62  # the register limit is 5 per minute per IP; the earlier accounts must age out of the window
  $r = Call 'POST' '/auth/register' $ms @{ email = $mEmail; password = $pw; full_name = 'Flow Mentor'; role = 'mentor' }
  Case 'register mentor 201' ($r.Status -eq 201)
  $mentorId = (Call 'GET' '/auth/me' $ms).Json.id
  $r = Call 'POST' '/auth/register' $m2 @{ email = "flow.mentor2.$stamp@example.com"; password = $pw; full_name = 'Closed Mentor'; role = 'mentor' }
  Case 'register second mentor 201' ($r.Status -eq 201) "status $($r.Status)"
  $mentor2Id = (Call 'GET' '/auth/me' $m2).Json.id
  $r = Call 'POST' '/auth/register' $i2 @{ email = "flow.investor2.$stamp@example.com"; password = $pw; full_name = 'Stranger Investor'; role = 'investor' }
  Case 'register second investor 201' ($r.Status -eq 201) "status $($r.Status)"
  $investorId = (Call 'GET' '/auth/me' $is).Json.id
  $investor2Id = (Call 'GET' '/auth/me' $i2).Json.id
  $founderId = (Call 'GET' '/auth/me' $fs).Json.id

  # role 403s
  Case 'role 403: entrepreneur GET /discover/startups' ((Call 'GET' '/discover/startups' $fs).Status -eq 403)
  Case 'role 403: mentor GET /discover/startups' ((Call 'GET' '/discover/startups' $ms).Status -eq 403)
  Case 'role 403: entrepreneur GET /investors/me' ((Call 'GET' '/investors/me' $fs).Status -eq 403)
  Case 'role 403: investor GET /mentors/me' ((Call 'GET' '/mentors/me' $is).Status -eq 403)
  Case 'role 403: investor POST /mentorships' ((Call 'POST' '/mentorships' $is @{ startup_id = $sid; mentor_id = $mentorId; goal = 'x' }).Status -eq 403)
  Case 'role 403: investor GET /mentor/startups' ((Call 'GET' '/mentor/startups' $is).Status -eq 403)
  Case 'role 403: mentor POST /connections' ((Call 'POST' '/connections' $ms @{ startup_id = $sid; message = 'x' }).Status -eq 403)
  Case 'role 403: investor PUT sharing' ((Call 'PUT' "/startups/$sid/sharing" $is @{ visibility = 'discoverable'; shared_sections = @() }).Status -eq 403)

  # a private startup is invisible to investors
  $r = Call 'GET' "/discover/startups/$sid" $is
  Case 'private startup: investor detail -> 404' ($r.Status -eq 404 -and (Code $r) -eq 'NOT_FOUND')
  $r = Call 'GET' "/discover/startups?q=$uq" $is
  Case 'private startup: not in the investor list' ($r.Status -eq 200 -and $r.Json.total -eq 0)
  Case 'private startup: investor connection request -> 404' ((Call 'POST' '/connections' $is @{ startup_id = $sid; message = 'Hello' }).Status -eq 404)
  Case 'private startup: investor save -> 404' ((Call 'POST' '/saved-startups' $is @{ startup_id = $sid }).Status -eq 404)
  Case 'private startup: investor search empty' ((Call 'GET' "/search?q=$uq" $is).Json.startups.Count -eq 0)
  Case 'private startup: founder cannot contact investors yet -> 409' ((Call 'POST' '/connections' $fs @{ startup_id = $sid; investor_id = $investorId; message = 'Hello' }).Status -eq 409)

  # investor profile and preferences
  $r = Call 'GET' '/investors/me' $is
  Case 'investor profile: defaults (exists false, null tickets)' ($r.Status -eq 200 -and $r.Json.exists -eq $false -and $null -eq $r.Json.ticket_min_inr -and $null -eq $r.Json.ticket_max_inr)
  Case 'investor profile: empty PATCH 422' ((Call 'PATCH' '/investors/me' $is @{}).Status -eq 422)
  Case 'investor profile: min above max 422' ((Call 'PATCH' '/investors/me' $is @{ ticket_min_inr = 10; ticket_max_inr = 5 }).Status -eq 422)
  Case 'investor profile: unknown industry 422' ((Call 'PATCH' '/investors/me' $is @{ industries = @('bogus') }).Status -eq 422)
  $r = Call 'PATCH' '/investors/me' $is @{ firm_name = 'Example Ventures'; industries = @('agriculture'); stages = @('mvp'); locations = @('Chennai'); business_models = @('b2b2c'); ticket_min_inr = 500000; ticket_max_inr = 5000000; risk_preference = 'medium' }
  Case 'investor profile: PATCH 200' ($r.Status -eq 200 -and $r.Json.exists -eq $true -and $r.Json.ticket_max_inr -eq 5000000) "$($r.Text)"
  Case 'me: investor has_profile true' ((Call 'GET' '/auth/me' $is).Json.has_profile -eq $true)

  # sharing controls
  Case 'sharing: unknown section 422' ((Call 'PUT' "/startups/$sid/sharing" $fs @{ visibility = 'discoverable'; shared_sections = @('bogus') }).Status -eq 422)
  Case 'sharing: duplicate section 422' ((Call 'PUT' "/startups/$sid/sharing" $fs @{ visibility = 'discoverable'; shared_sections = @('swot','swot') }).Status -eq 422)
  Case 'sharing: another entrepreneur -> 404' ((Call 'PUT' "/startups/$sid/sharing" $f2 @{ visibility = 'discoverable'; shared_sections = @() }).Status -eq 404)
  $r = Call 'PUT' "/startups/$sid/sharing" $fs @{ visibility = 'discoverable'; shared_sections = @('validation','swot') }
  Case 'sharing: PUT discoverable with two sections' ($r.Status -eq 200 -and $r.Json.visibility -eq 'discoverable' -and @($r.Json.shared_sections).Count -eq 2) "$($r.Text)"
  Case 'sharing: PUT is idempotent' ((Call 'PUT' "/startups/$sid/sharing" $fs @{ visibility = 'discoverable'; shared_sections = @('validation','swot') }).Status -eq 200)
  $pv = Call 'GET' "/startups/$sid/sharing-preview" $fs
  $iv = Call 'GET' "/discover/startups/$sid" $is
  Case 'investor detail 200 for a discoverable startup' ($iv.Status -eq 200) "status $($iv.Status) $($iv.Text)"
  $pvj = $pv.Json.view | ConvertTo-Json -Depth 20 -Compress
  $ivj = $iv.Json.startup | ConvertTo-Json -Depth 20 -Compress
  Case 'sharing-preview equals the investor view' ($pvj -eq $ivj)
  Case 'investor view: only the two shared sections' ((Names $iv.Json.startup.sections) -eq 'swot,validation')
  Case 'investor view: owner_name null before an accepted connection' ($null -eq $iv.Json.startup.owner_name)
  Case 'investor view: no email, owner_id or available_resources' (-not ($iv.Text -match 'example\.com|owner_id|available_resources|One partner farm|"email"'))
  Case 'investor view: evidence notes travel with validation' ($iv.Json.startup.evidence_notes -match 'pilot')
  $r = Call 'PUT' "/startups/$sid/sharing" $fs @{ visibility = 'discoverable'; shared_sections = @('swot') }
  $iv2 = Call 'GET' "/discover/startups/$sid" $is
  Case 'investor view: validation unshared -> evidence_notes absent and section missing' ((Names $iv2.Json.startup.sections) -eq 'swot' -and $null -eq $iv2.Json.startup.evidence_notes)
  $r = Call 'PUT' "/startups/$sid/sharing" $fs @{ visibility = 'discoverable'; shared_sections = @() }
  $iv3 = Call 'GET' "/discover/startups/$sid" $is
  Case 'investor view: nothing shared -> overview only' ((Names $iv3.Json.startup.sections) -eq '' -and @($iv3.Json.startup.shared_sections).Count -eq 0)
  $r = Call 'PUT' "/startups/$sid/sharing" $fs @{ visibility = 'discoverable'; shared_sections = @('validation','swot') }

  # discovery: filters, match, determinism
  $list = Call 'GET' "/discover/startups?q=$uq" $is
  $item = $list.Json.items | Where-Object { $_.id -eq $sid }
  Case 'discover: startup listed with overview fields only' ($list.Status -eq 200 -and $item -and -not ($list.Text -match 'owner|email|available_resources|evidence_notes'))
  Case 'discover: match 100 with six reasons and not saved' ($item.match_pct -eq 100 -and @($item.match_reasons).Count -eq 6 -and $item.is_saved -eq $false) "$($list.Text)"
  $list2 = Call 'GET' "/discover/startups?q=$uq" $is
  Case 'discover: match percentage deterministic across two calls' (($list.Json.items | ConvertTo-Json -Depth 10 -Compress) -eq ($list2.Json.items | ConvertTo-Json -Depth 10 -Compress))
  function InList($qs) { $x = Call 'GET' "/discover/startups?q=$uq&$qs" $is; return @($x.Json.items | Where-Object { $_.id -eq $sid }).Count -eq 1 }
  Case 'filter industry=agriculture includes' (InList 'industry=agriculture')
  Case 'filter industry=fintech excludes' (-not (InList 'industry=fintech'))
  Case 'filter industry repeatable (fintech + agriculture)' (InList 'industry=fintech&industry=agriculture')
  Case 'filter stage=mvp includes, stage=idea excludes' ((InList 'stage=mvp') -and -not (InList 'stage=idea'))
  Case 'filter business_model=b2b2c includes, b2c excludes' ((InList 'business_model=b2b2c') -and -not (InList 'business_model=b2c'))
  Case 'filter location=chennai includes (case-insensitive), delhi excludes' ((InList 'location=chennai') -and -not (InList 'location=delhi'))
  Case 'filter funding 1.0M..2.0M includes, min 2.0M excludes' ((InList 'funding_min=1000000&funding_max=2000000') -and -not (InList 'funding_min=2000000'))
  Case 'filter funding_max below funding_min -> 422' ((Call 'GET' '/discover/startups?funding_min=500&funding_max=100' $is).Status -eq 422)
  Case 'filter unknown industry -> 422' ((Call 'GET' '/discover/startups?industry=bogus' $is).Status -eq 422)
  Case 'filter LIKE wildcard is escaped (q=%) matches nothing' ((Call 'GET' '/discover/startups?q=%25' $is).Json.total -eq 0)
  Case 'filter limit out of range -> 422' ((Call 'GET' '/discover/startups?limit=500' $is).Status -eq 422)

  # no preferences: null, not zero; one unrelated preference: 0, not null
  $r = Call 'PATCH' '/investors/me' $i2 @{ bio = 'Example bio only' }
  Case 'no preferences: investor profile created' ($r.Status -eq 200)
  $x = Call 'GET' "/discover/startups?q=$uq" $i2
  Case 'no preferences: match_pct is null (not 0)' (($x.Json.items | Where-Object { $_.id -eq $sid }).match_pct -eq $null -and $x.Json.has_preferences -eq $false)
  $r = Call 'PATCH' '/investors/me' $i2 @{ industries = @('fintech') }
  $x = Call 'GET' "/discover/startups?q=$uq" $i2
  $zero = $x.Json.items | Where-Object { $_.id -eq $sid }
  Case 'one unrelated preference: match_pct is 0 (not null)' ($null -ne $zero.match_pct -and $zero.match_pct -eq 0)
  $d = Call 'GET' "/investors?startup_id=$sid" $fs
  $card = $d.Json.items | Where-Object { $_.id -eq $investorId }
  Case 'investor directory: card for the investor with match 100' ($d.Status -eq 200 -and $card.match_pct -eq 100)
  Case 'investor directory: card keys are the whitelist' ((Names $card) -eq 'bio,business_models,firm_name,full_name,id,industries,locations,match_pct,match_reasons,risk_preference,stages,ticket_max_inr,ticket_min_inr')
  Case 'investor directory: no email, password_hash, created_at, is_active, owner_id' (-not ($d.Text -match 'email|password_hash|created_at|is_active|owner_id'))
  $d0 = Call 'GET' '/investors' $fs
  Case 'investor directory without startup_id: match null' ((($d0.Json.items | Where-Object { $_.id -eq $investorId }).match_pct) -eq $null)
  Case 'investor directory: not owned startup_id -> 404' ((Call 'GET' "/investors?startup_id=$sid" $f2).Status -eq 404)
  Case 'investor directory: investor role -> 403' ((Call 'GET' '/investors' $is).Status -eq 403)

  # match snapshot notification, once
  $r = Call 'GET' '/notifications?limit=50' $is
  Case 'startup_match notification created once for this startup (>= 70)' (@($r.Json.items | Where-Object { $_.type -eq 'startup_match' -and $_.link -match $sid }).Count -eq 1) "types: $((Types $r) -join ',')"
  $r = Call 'PATCH' "/startups/$sid" $fs @{ target_audience = 'Neighbourhood grocery stores, restaurants and urban households' }
  $r = Call 'GET' '/notifications?limit=50' $is
  Case 'startup_match notification not repeated after a startup edit' (@($r.Json.items | Where-Object { $_.type -eq 'startup_match' -and $_.link -match $sid }).Count -eq 1)

  # saved startups
  $r = Call 'POST' '/saved-startups' $is @{ startup_id = $sid }
  Case 'save startup 200' ($r.Status -eq 200 -and $r.Json.saved -eq $true)
  Case 'save startup is idempotent' ((Call 'POST' '/saved-startups' $is @{ startup_id = $sid }).Status -eq 200)
  $r = Call 'GET' '/saved-startups' $is
  Case 'saved list contains it, flagged saved' ($r.Json.total -eq 1 -and $r.Json.items[0].id -eq $sid -and $r.Json.items[0].is_saved -eq $true)
  Case 'saved list: investor dashboard saved_count 1' ((Call 'GET' '/dashboard' $is).Json.saved_count -eq 1)

  # ---- connections, both directions ----
  $r = Call 'POST' '/connections' $fs @{ startup_id = $sid; message = 'We would love your view on our pilot.' }
  Case 'connection: entrepreneur without investor_id -> 422' ($r.Status -eq 422)
  $r = Call 'POST' '/connections' $fs @{ startup_id = $sid; investor_id = $mentorId; message = 'Hello' }
  Case 'connection: a mentor id is not an investor -> 404' ($r.Status -eq 404)
  $r = Call 'POST' '/connections' $fs @{ startup_id = $sid; investor_id = $investorId; message = 'We would love your view on our pilot.' }
  Case 'connection: entrepreneur-initiated 201 pending' ($r.Status -eq 201 -and $r.Json.status -eq 'pending' -and $r.Json.initiated_by -eq 'entrepreneur') "status $($r.Status) $($r.Text)"
  $cid = $r.Json.id
  Case 'connection: investor name hidden from the founder while pending' ($null -eq $r.Json.counterpart.full_name -and $r.Json.counterpart.role -eq 'investor')
  Case 'connection: duplicate pending -> 409' ((Call 'POST' '/connections' $fs @{ startup_id = $sid; investor_id = $investorId; message = 'again' }).Status -eq 409)
  Case 'connection: investor with investor_id in body -> 422' ((Call 'POST' '/connections' $is @{ startup_id = $sid; investor_id = $investorId; message = 'x' }).Status -eq 422)
  Case 'connection: investor POST while pending -> 409' ((Call 'POST' '/connections' $is @{ startup_id = $sid; message = 'x' }).Status -eq 409)
  $r = Call 'GET' '/connections' $is
  $ic = $r.Json.items | Where-Object { $_.id -eq $cid }
  Case 'connection: investor sees the request, founder name hidden, no email' ($ic -and $null -eq $ic.counterpart.full_name -and $ic.startup_name -match 'Renamed' -and -not ($r.Text -match 'example\.com|"email"'))
  Case 'connection: stranger investor cannot read or act (404)' ((Call 'PATCH' "/connections/$cid" $i2 @{ action = 'accept' }).Status -eq 404)
  Case 'connection: stranger entrepreneur cannot act (404)' ((Call 'PATCH' "/connections/$cid" $f2 @{ action = 'withdraw' }).Status -eq 404)
  Case 'connection: initiator cannot accept own request -> 409' ((Call 'PATCH' "/connections/$cid" $fs @{ action = 'accept' }).Status -eq 409)
  Case 'connection: recipient cannot withdraw -> 409' ((Call 'PATCH' "/connections/$cid" $is @{ action = 'withdraw' }).Status -eq 409)
  Case 'connection: end while pending -> 409' ((Call 'PATCH' "/connections/$cid" $is @{ action = 'end' }).Status -eq 409)
  Case 'connection: bad action -> 422' ((Call 'PATCH' "/connections/$cid" $is @{ action = 'explode' }).Status -eq 422)
  $r = Call 'GET' '/dashboard' $is
  Case 'investor dashboard: pending_requests 1' ($r.Json.pending_requests -eq 1)
  Case 'thread before acceptance: stranger pair is 404' ((Call 'GET' "/messages/threads/$founderId" $is).Status -eq 404)
  Case 'message before acceptance -> 404' ((Call 'POST' '/messages' $is @{ recipient_id = $founderId; body = 'hi' }).Status -eq 404)
  $r = Call 'PATCH' "/connections/$cid" $is @{ action = 'accept' }
  Case 'connection: investor accepts' ($r.Status -eq 200 -and $r.Json.status -eq 'accepted' -and $r.Json.counterpart.full_name -eq 'Flow Founder Renamed') "$($r.Text)"
  $iv = Call 'GET' "/discover/startups/$sid" $is
  Case 'investor view: owner_name only after acceptance' ($iv.Json.startup.owner_name -eq 'Flow Founder Renamed' -and -not ($iv.Text -match 'example\.com|"email"|owner_id'))
  $pv = Call 'GET' "/startups/$sid/sharing-preview" $fs
  Case 'sharing-preview still hides the owner name' ($null -eq $pv.Json.view.owner_name)
  $r = Call 'GET' '/dashboard' $is
  Case 'investor dashboard: recent connection and top match' (@($r.Json.recent_connections).Count -ge 1 -and (@($r.Json.top_matches | Where-Object { $_.startup_id -eq $sid }).Count -eq 1) -and $r.Json.startup_opportunities -ge 1) "$($r.Text)"

  # ---- messages ----
  $r = Call 'POST' '/messages' $is @{ recipient_id = $founderId; body = 'Thanks for connecting. Could you share your order numbers?' }
  Case 'message: investor to founder 201' ($r.Status -eq 201 -and $r.Json.mine -eq $true) "$($r.Text)"
  $r = Call 'POST' '/messages' $is @{ recipient_id = $founderId; body = 'Also, how many farms are live?' }
  Case 'message: second message 201' ($r.Status -eq 201)
  Case 'message: whitespace-only body 422' ((Call 'POST' '/messages' $is @{ recipient_id = $founderId; body = '    ' }).Status -eq 422)
  Case 'message: body over 2000 chars 422' ((Call 'POST' '/messages' $is @{ recipient_id = $founderId; body = ('a' * 2001) }).Status -eq 422)
  Case 'message: to yourself -> 404' ((Call 'POST' '/messages' $is @{ recipient_id = $investorId; body = 'me' }).Status -eq 404)
  Case 'message: stranger investor -> 404' ((Call 'POST' '/messages' $i2 @{ recipient_id = $founderId; body = 'hi' }).Status -eq 404)
  Case 'message: stranger mentor thread read -> 404' ((Call 'GET' "/messages/threads/$founderId" $ms).Status -eq 404)
  $r = Call 'GET' '/messages/threads' $fs
  $th = $r.Json.items | Where-Object { $_.counterpart.id -eq $investorId }
  Case 'threads: counterpart whitelist, unread 2, can_send' ($th.unread_count -eq 2 -and $th.can_send -eq $true -and (Names $th.counterpart) -eq 'full_name,id,role' -and -not ($r.Text -match 'example\.com|"email"'))
  Case 'unread-count 2' ((Call 'GET' '/messages/unread-count' $fs).Json.count -eq 2)
  $nn = Call 'GET' '/notifications?limit=50' $fs
  Case 'message notification de-duplicated per sender (one unread)' (@($nn.Json.items | Where-Object { $_.type -eq 'message_received' -and $null -eq $_.read_at }).Count -eq 1)
  $r = Call 'GET' "/messages/threads/$investorId" $fs
  Case 'thread read: ascending, open' ($r.Status -eq 200 -and $r.Json.items.Count -eq 2 -and $r.Json.state -eq 'open' -and $r.Json.items[0].body -match 'order numbers')
  $r = Call 'POST' "/messages/threads/$investorId/read" $fs
  Case 'thread mark read' ($r.Status -eq 200 -and $r.Json.updated -eq 2)
  Case 'unread-count 0 after read' ((Call 'GET' '/messages/unread-count' $fs).Json.count -eq 0)
  $nn = Call 'GET' '/notifications?limit=50' $fs
  Case 'opening the thread marked the message notification read' (@($nn.Json.items | Where-Object { $_.type -eq 'message_received' -and $null -eq $_.read_at }).Count -eq 0)
  $r = Call 'POST' '/messages' $is @{ recipient_id = $founderId; body = 'One more question after you read.' }
  $nn = Call 'GET' '/notifications?limit=50' $fs
  Case 'new message after reading creates a new notification' (@($nn.Json.items | Where-Object { $_.type -eq 'message_received' -and $null -eq $_.read_at }).Count -eq 1)
  $r = Call 'POST' '/messages' $fs @{ recipient_id = $investorId; body = 'Happy to share. Sending a summary tomorrow.' }
  Case 'message: founder reply 201' ($r.Status -eq 201)

  # end connection: read_only
  $r = Call 'PATCH' "/connections/$cid" $fs @{ action = 'end' }
  Case 'connection: founder ends it' ($r.Status -eq 200 -and $r.Json.status -eq 'ended')
  $r = Call 'POST' '/messages' $is @{ recipient_id = $founderId; body = 'Are you still there?' }
  Case 'message after end -> 409 CONFLICT' ($r.Status -eq 409 -and (Code $r) -eq 'CONFLICT') "status $($r.Status)"
  $r = Call 'GET' "/messages/threads/$founderId" $is
  Case 'thread stays readable (read_only, can_send false)' ($r.Status -eq 200 -and $r.Json.state -eq 'read_only' -and $r.Json.can_send -eq $false -and $r.Json.items.Count -ge 4)
  Case 'investor view: owner_name hidden again after the connection ended' ($null -eq (Call 'GET' "/discover/startups/$sid" $is).Json.startup.owner_name)
  # re-request while ended: resets to pending, thread stays read_only
  $r = Call 'POST' '/connections' $is @{ startup_id = $sid; message = 'Reopening: we would like to continue the talk.' }
  Case 'connection: investor re-request resets the ended row to pending' ($r.Status -eq 201 -and $r.Json.id -eq $cid -and $r.Json.status -eq 'pending' -and $r.Json.initiated_by -eq 'investor') "$($r.Text)"
  $r = Call 'GET' "/messages/threads/$investorId" $fs
  Case 'thread read_only after a re-request reset to pending' ($r.Status -eq 200 -and $r.Json.state -eq 'read_only' -and $r.Json.can_send -eq $false)
  $r = Call 'PATCH' "/connections/$cid" $fs @{ action = 'decline' }
  Case 'connection: founder declines the re-request' ($r.Status -eq 200 -and $r.Json.status -eq 'declined')
  $r = Call 'POST' '/connections' $fs @{ startup_id = $sid; investor_id = $investorId; message = 'We would like to try again.' }
  Case 'connection: declined then re-requested by the founder resets to pending' ($r.Status -eq 201 -and $r.Json.id -eq $cid -and $r.Json.status -eq 'pending' -and $r.Json.initiated_by -eq 'entrepreneur')
  $r = Call 'PATCH' "/connections/$cid" $fs @{ action = 'withdraw' }
  Case 'connection: initiator withdraws' ($r.Status -eq 200 -and $r.Json.status -eq 'withdrawn')
  $r = Call 'POST' '/connections' $fs @{ startup_id = $sid; investor_id = $investorId; message = 'Last attempt, please.' }
  $r = Call 'PATCH' "/connections/$cid" $is @{ action = 'accept' }
  Case 'connection: re-accepted, messaging open again' ($r.Status -eq 200 -and $r.Json.status -eq 'accepted' -and (Call 'POST' '/messages' $is @{ recipient_id = $founderId; body = 'Back on.' }).Status -eq 201)
  Case 'founder dashboard: investor_connections counts the accepted one' ((Call 'GET' '/dashboard' $fs).Json.metrics.investor_connections -eq 1)

  # pending request on a startup that went private hides the name
  $startupB = $startup.Clone(); $startupB.name = "Flow Second $stamp"
  $r = Call 'POST' '/startups' $fs $startupB
  $sidB = $r.Json.id
  $r = Call 'PUT' "/startups/$sidB/sharing" $fs @{ visibility = 'discoverable'; shared_sections = @() }
  $r = Call 'POST' '/connections' $is @{ startup_id = $sidB; message = 'Interested in your second startup.' }
  Case 'connection: investor-initiated 201 pending' ($r.Status -eq 201 -and $r.Json.initiated_by -eq 'investor' -and $r.Json.available -eq $true)
  $cidB = $r.Json.id
  $r = Call 'POST' '/saved-startups' $is @{ startup_id = $sidB }
  $r = Call 'PUT' "/startups/$sidB/sharing" $fs @{ visibility = 'private'; shared_sections = @() }
  $r = Call 'GET' '/connections' $is
  $icb = $r.Json.items | Where-Object { $_.id -eq $cidB }
  Case 'private startup: pending request shows as no longer available, name hidden' ($icb.available -eq $false -and $null -eq $icb.startup_name -and $null -eq $icb.startup -and -not ($r.Text -match 'Flow Second'))
  Case 'private startup: investor detail -> 404 again' ((Call 'GET' "/discover/startups/$sidB" $is).Status -eq 404)
  $r = Call 'GET' '/saved-startups' $is
  Case 'private startup: disappears from the saved list' (@($r.Json.items | Where-Object { $_.id -eq $sidB }).Count -eq 0)
  Case 'private startup: founder sees the investor request' (@((Call 'GET' '/connections' $fs).Json.items | Where-Object { $_.id -eq $cidB }).Count -eq 1)
  $r = Call 'PATCH' "/connections/$cidB" $fs @{ action = 'decline' }
  Case 'private startup: founder declines' ($r.Status -eq 200 -and $r.Json.status -eq 'declined')
  $r = Call 'DELETE' "/saved-startups/$sid" $is
  Case 'unsave 204, idempotent' ($r.Status -eq 204 -and (Call 'DELETE' "/saved-startups/$sid" $is).Status -eq 204)

  # ---- mentors ----
  $r = Call 'GET' '/mentors/me' $ms
  Case 'mentor profile: defaults' ($r.Status -eq 200 -and $r.Json.exists -eq $false -and $r.Json.availability -eq 'open')
  Case 'mentor profile: empty headline 422' ((Call 'PATCH' '/mentors/me' $ms @{ headline = '' }).Status -eq 422)
  Case 'mentor profile: unknown function 422' ((Call 'PATCH' '/mentors/me' $ms @{ specializations = @('bogus') }).Status -eq 422)
  Case 'mentor unlisted without a headline' (@((Call 'GET' '/mentors' $fs).Json.items | Where-Object { $_.id -eq $mentorId }).Count -eq 0)
  $r = Call 'PATCH' '/mentors/me' $ms @{ headline = 'Operations mentor'; bio = 'Example bio.'; specializations = @('operations'); industries = @('agriculture'); stages = @('mvp'); years_experience = 5; availability = 'open' }
  Case 'mentor profile: PATCH 200' ($r.Status -eq 200 -and $r.Json.exists -eq $true) "$($r.Text)"
  $r = Call 'PATCH' '/mentors/me' $m2 @{ headline = 'Closed mentor'; availability = 'closed'; specializations = @('operations'); industries = @('agriculture'); stages = @('mvp') }
  $d = Call 'GET' "/mentors?startup_id=$sid" $fs
  $mc = $d.Json.items | Where-Object { $_.id -eq $mentorId }
  Case 'mentor directory: card with match 80 or 100 and the exact label' ($d.Status -eq 200 -and $mc.match_pct -in @(80,100) -and $mc.match_label -eq "Fit with your startup's industry, stage and weakest area. This is not a prediction of mentoring success.") "$($d.Text)"
  Case 'mentor directory: card keys are the whitelist' ((Names $mc) -eq 'availability,bio,full_name,headline,id,industries,match_label,match_pct,specializations,stages,years_experience')
  Case 'mentor directory: no email, password_hash, created_at, is_active, owner_id' (-not ($d.Text -match 'email|password_hash|created_at|is_active|owner_id'))
  Case 'mentor directory: closed mentor hidden by default' (@($d.Json.items | Where-Object { $_.id -eq $mentor2Id }).Count -eq 0)
  Case 'mentor directory: include_closed shows it' (@((Call 'GET' "/mentors?include_closed=true" $fs).Json.items | Where-Object { $_.id -eq $mentor2Id }).Count -eq 1)
  Case 'mentor directory: specialization filter' (@((Call 'GET' '/mentors?specialization=legal' $fs).Json.items | Where-Object { $_.id -eq $mentorId }).Count -eq 0 -and @((Call 'GET' '/mentors?specialization=operations' $fs).Json.items | Where-Object { $_.id -eq $mentorId }).Count -eq 1)
  Case 'mentor directory: not owned startup_id -> 404' ((Call 'GET' "/mentors?startup_id=$sid" $f2).Status -eq 404)
  Case 'mentorship: closed availability -> 409' ((Call 'POST' '/mentorships' $fs @{ startup_id = $sid; mentor_id = $mentor2Id; goal = 'Help please' }).Status -eq 409)
  Case 'mentorship: another entrepreneur startup -> 404' ((Call 'POST' '/mentorships' $f2 @{ startup_id = $sid; mentor_id = $mentorId; goal = 'Help' }).Status -eq 404)
  Case 'mentorship: an investor id is not a mentor -> 404' ((Call 'POST' '/mentorships' $fs @{ startup_id = $sid; mentor_id = $investorId; goal = 'Help' }).Status -eq 404)
  $r = Call 'POST' '/mentorships' $fs @{ startup_id = $sid; mentor_id = $mentorId; goal = 'Plan the first 100 customers and test pricing.' }
  Case 'mentorship: 201 pending' ($r.Status -eq 201 -and $r.Json.status -eq 'pending') "status $($r.Status) $($r.Text)"
  $mid = $r.Json.id
  Case 'mentorship: duplicate pending -> 409' ((Call 'POST' '/mentorships' $fs @{ startup_id = $sid; mentor_id = $mentorId; goal = 'again' }).Status -eq 409)
  $r = Call 'GET' '/mentorships' $ms
  $mp = $r.Json.items | Where-Object { $_.id -eq $mid }
  Case 'mentorship: pending mentor payload is minimal' ((Names $mp) -eq 'goal,id,industry,stage,startup_name,status' -and -not ($r.Text -match 'example\.com|"email"|startup_id|full_name'))
  Case 'mentorship: pending mentor cannot open the startup (404)' ((Call 'GET' "/mentor/startups/$sid" $ms).Status -eq 404)
  Case 'mentorship: pending mentor list of assigned startups is empty' ((Call 'GET' '/mentor/startups' $ms).Json.total -eq 0)
  $mn = Call 'GET' '/notifications?limit=50' $ms
  Case 'mentorship request notification uses only the minimal fields' (@($mn.Json.items | Where-Object { $_.type -eq 'mentorship_requested' -and $_.body -match 'agriculture' -and -not ($_.body -match 'Plan the first') }).Count -eq 1)
  Case 'mentorship: stranger mentor cannot act (404)' ((Call 'PATCH' "/mentorships/$mid" $m2 @{ action = 'accept' }).Status -eq 404)
  Case 'mentorship: founder cannot accept own request -> 409' ((Call 'PATCH' "/mentorships/$mid" $fs @{ action = 'accept' }).Status -eq 409)
  Case 'mentorship: session before acceptance -> 409' ((Call 'POST' "/mentorships/$mid/sessions" $fs @{ scheduled_at = (Iso (Get-Date).AddDays(2)); duration_minutes = 30; topic = 'Early' }).Status -eq 409)

  # ================= Phase 4: roadmap (before the mentor accepts) =================
  $r = Call 'GET' "/startups/$sid/roadmap" $fs
  Case 'roadmap: not generated yet' ($r.Status -eq 200 -and $r.Json.generated -eq $false -and @($r.Json.milestones).Count -eq 0 -and $r.Json.total -eq 8) "$($r.Text)"
  Case 'roadmap: other entrepreneur cannot generate (404)' ((Call 'POST' "/startups/$sid/roadmap/generate" $f2).Status -eq 404)
  Case 'roadmap: mentor cannot generate (403)' ((Call 'POST' "/startups/$sid/roadmap/generate" $ms).Status -eq 403)
  Case 'roadmap: investor cannot read (403)' ((Call 'GET' "/startups/$sid/roadmap" $is).Status -eq 403)
  $r = Call 'POST' "/startups/$sid/roadmap/generate" $fs
  $stages = 'idea_validation,customer_research,market_research,mvp_development,product_testing,marketing_launch,customer_acquisition,investor_preparation'
  $dues = @($r.Json.milestones | ForEach-Object { $_.due_date })
  Case 'roadmap: generate gives 8 todo milestones in the fixed order' ($r.Status -eq 200 -and @($r.Json.milestones).Count -eq 8 -and (@($r.Json.milestones | ForEach-Object { $_.stage }) -join ',') -eq $stages -and @($r.Json.milestones | Where-Object { $_.status -ne 'todo' }).Count -eq 0 -and @($r.Json.replaced).Count -eq 8 -and @($r.Json.kept).Count -eq 0 -and $r.Json.is_mock -eq $true) "$($r.Text)"
  Case 'roadmap: target dates do not decrease and tasks are 3-6' ((($dues | Sort-Object) -join ',') -eq ($dues -join ',') -and @($r.Json.milestones | Where-Object { $_.tasks_total -lt 3 -or $_.tasks_total -gt 6 }).Count -eq 0)
  $m0 = $r.Json.milestones[0]; $m1 = $r.Json.milestones[1]; $m2s = $r.Json.milestones[2]
  $r = Call 'PATCH' "/milestones/$($m0.id)" $fs @{ status = 'in_progress' }
  Case 'roadmap: owner updates milestone status' ($r.Status -eq 200 -and $r.Json.status -eq 'in_progress' -and $null -eq $r.Json.completed_at) "$($r.Text)"
  $ticked = @($m1.tasks | ForEach-Object { @{ id = $_.id; text = $_.text; done = ($_.id -eq 't1') } })
  $r = Call 'PATCH' "/milestones/$($m1.id)" $fs @{ tasks = $ticked }
  Case 'roadmap: owner ticks a task; status stays todo (independent)' ($r.Status -eq 200 -and $r.Json.tasks_done -eq 1 -and $r.Json.status -eq 'todo') "$($r.Text)"
  Case 'roadmap: empty PATCH body -> 422' ((Call 'PATCH' "/milestones/$($m0.id)" $fs @{}).Status -eq 422)
  Case 'roadmap: unknown field -> 422' ((Call 'PATCH' "/milestones/$($m0.id)" $fs @{ position = 3 }).Status -eq 422)
  Case 'roadmap: bad status -> 422' ((Call 'PATCH' "/milestones/$($m0.id)" $fs @{ status = 'finished' }).Status -eq 422)
  Case 'roadmap: pending mentor cannot read (404)' ((Call 'GET' "/startups/$sid/roadmap" $ms).Status -eq 404)
  Case 'roadmap: pending mentor cannot edit (404)' ((Call 'PATCH' "/milestones/$($m2s.id)" $ms @{ status = 'done' }).Status -eq 404)
  Case 'roadmap: other entrepreneur cannot edit (404)' ((Call 'PATCH' "/milestones/$($m2s.id)" $f2 @{ status = 'done' }).Status -eq 404)
  $r = Call 'GET' "/startups/$sid/roadmap" $fs
  Case 'roadmap: regeneration preview keeps the two touched milestones' ((@($r.Json.regeneration_preview.keep) -join ',') -eq 'idea_validation,customer_research' -and @($r.Json.regeneration_preview.replace).Count -eq 6 -and $r.Json.role -eq 'owner') "$($r.Text)"
  $r = Call 'GET' '/dashboard' $fs
  $pg = $r.Json.progress | Where-Object { $_.startup_id -eq $sid }
  Case 'dashboard: roadmap progress is 0 of 8' ($pg.milestones_done -eq 0 -and $pg.milestones_total -eq 8)

  $r = Call 'PATCH' "/mentorships/$mid" $ms @{ action = 'accept' }
  Case 'mentorship: mentor accepts' ($r.Status -eq 200 -and $r.Json.status -eq 'accepted' -and $r.Json.startup_id -eq $sid -and $r.Json.counterpart.full_name -eq 'Flow Founder Renamed') "$($r.Text)"

  # mentor access: overview + shared sections, even while private; investors get nothing
  $r = Call 'GET' "/mentor/startups/$sid" $ms
  Case 'mentor view: accepted mentor sees the startup, shared sections and the owner name' ($r.Status -eq 200 -and (Names $r.Json.startup.sections) -eq 'swot,validation' -and $r.Json.startup.owner_name -eq 'Flow Founder Renamed' -and -not ($r.Text -match 'example\.com|"email"|owner_id|available_resources'))
  $r = Call 'PUT' "/startups/$sid/sharing" $fs @{ visibility = 'private'; shared_sections = @('validation','swot') }
  Case 'private + sections: investor sees nothing (404)' ((Call 'GET' "/discover/startups/$sid" $is).Status -eq 404)
  $r = Call 'GET' "/mentor/startups/$sid" $ms
  Case 'private + sections: accepted mentor still sees overview and the sections' ($r.Status -eq 200 -and (Names $r.Json.startup.sections) -eq 'swot,validation')
  Case 'mentor search finds the accepted startup' (@((Call 'GET' "/search?q=$uq" $ms).Json.startups).Count -eq 1)
  Case 'stranger mentor search finds nothing' (@((Call 'GET' "/search?q=$uq" $m2).Json.startups).Count -eq 0)
  Case 'stranger mentor cannot open the startup (404)' ((Call 'GET' "/mentor/startups/$sid" $m2).Status -eq 404)

  # ================= Phase 4: roadmap (after the mentor accepts) =================
  $r = Call 'GET' "/startups/$sid/roadmap" $ms
  Case 'roadmap: accepted mentor reads it' ($r.Status -eq 200 -and @($r.Json.milestones).Count -eq 8 -and $r.Json.role -eq 'mentor' -and -not ($r.Text -match 'example\.com|"email"')) "$($r.Text)"
  $r = Call 'GET' "/mentor/startups/$sid" $ms
  Case 'roadmap: mentor startup view includes the roadmap' ($r.Status -eq 200 -and @($r.Json.startup.roadmap).Count -eq 8)
  $r = Call 'PATCH' "/milestones/$($m2s.id)" $ms @{ status = 'done'; due_date = '2031-01-15' }
  Case 'roadmap: accepted mentor edits a milestone' ($r.Status -eq 200 -and $r.Json.status -eq 'done' -and $r.Json.due_date -eq '2031-01-15' -and $null -ne $r.Json.completed_at) "$($r.Text)"
  Case 'roadmap: stranger mentor cannot read or edit (404)' ((Call 'GET' "/startups/$sid/roadmap" $m2).Status -eq 404 -and (Call 'PATCH' "/milestones/$($m2s.id)" $m2 @{ status = 'todo' }).Status -eq 404)
  $del = Call 'DELETE' "/milestones/$($m2s.id)" $ms
  Case 'roadmap: no delete route for the mentor (405)' ($del.Status -eq 405) "status $($del.Status)"
  Case 'roadmap: no delete route for the owner (405)' ((Call 'DELETE' "/milestones/$($m2s.id)" $fs).Status -eq 405)
  $r = Call 'POST' "/startups/$sid/roadmap/generate" $fs
  $byStage = @{}; foreach ($x in $r.Json.milestones) { $byStage[$x.stage] = $x }
  Case 'roadmap: regeneration keeps edited, ticked and non-todo milestones' ($r.Status -eq 200 -and (@($r.Json.kept) -join ',') -eq 'idea_validation,customer_research,market_research' -and @($r.Json.replaced).Count -eq 5 -and $byStage['idea_validation'].status -eq 'in_progress' -and $byStage['customer_research'].tasks_done -eq 1 -and $byStage['market_research'].due_date -eq '2031-01-15') "$($r.Text)"
  $r = Call 'GET' '/dashboard' $fs
  $pg = $r.Json.progress | Where-Object { $_.startup_id -eq $sid }
  Case 'dashboard: roadmap progress is 1 of 8 after the mentor edit' ($pg.milestones_done -eq 1 -and $pg.milestones_total -eq 8)
  $r = Call 'GET' '/dashboard' $ms
  $mp4 = $r.Json.roadmap_progress | Where-Object { $_.startup_id -eq $sid }
  Case 'mentor dashboard: roadmap_progress per assigned startup' ($mp4.milestones_done -eq 1 -and $mp4.milestones_total -eq 8)
  $r = Call 'PUT' "/startups/$sid/sharing" $fs @{ visibility = 'discoverable'; shared_sections = @('validation','swot') }

  # feedback
  Case 'feedback: stranger mentor -> 404' ((Call 'GET' "/startups/$sid/feedback" $m2).Status -eq 404)
  Case 'feedback: investor -> 403' ((Call 'GET' "/startups/$sid/feedback" $is).Status -eq 403)
  Case 'feedback: founder cannot post -> 403' ((Call 'POST' "/startups/$sid/feedback" $fs @{ kind = 'feedback'; title = 'x'; body = 'y' }).Status -eq 403)
  Case 'feedback: bad section 422' ((Call 'POST' "/startups/$sid/feedback" $ms @{ kind = 'feedback'; section = 'bogus'; title = 'x'; body = 'y' }).Status -eq 422)
  $r = Call 'POST' "/startups/$sid/feedback" $ms @{ kind = 'guidance'; section = 'validation'; title = 'Tighten the pilot metrics'; body = 'Track reorder rate and delivery time per store.' }
  Case 'feedback: mentor posts 201' ($r.Status -eq 201 -and $r.Json.mentor.full_name -eq 'Flow Mentor' -and -not ($r.Text -match 'example\.com|"email"')) "$($r.Text)"
  $r = Call 'GET' "/startups/$sid/feedback" $fs
  Case 'feedback: owner reads it' ($r.Status -eq 200 -and $r.Json.total -eq 1 -and $r.Json.items[0].title -match 'pilot metrics')

  # sessions
  $future = Iso (Get-Date).AddDays(3)
  Case 'session: naive datetime -> 422' ((Call 'POST' "/mentorships/$mid/sessions" $ms @{ scheduled_at = '2030-01-01T10:00:00'; duration_minutes = 30; topic = 'x' }).Status -eq 422)
  Case 'session: in the past -> 422' ((Call 'POST' "/mentorships/$mid/sessions" $ms @{ scheduled_at = (Iso (Get-Date).AddHours(-2)); duration_minutes = 30; topic = 'x' }).Status -eq 422)
  Case 'session: more than 365 days ahead -> 422' ((Call 'POST' "/mentorships/$mid/sessions" $ms @{ scheduled_at = (Iso (Get-Date).AddDays(400)); duration_minutes = 30; topic = 'x' }).Status -eq 422)
  Case 'session: duration not a multiple of 5 -> 422' ((Call 'POST' "/mentorships/$mid/sessions" $ms @{ scheduled_at = $future; duration_minutes = 47; topic = 'x' }).Status -eq 422)
  Case 'session: duration out of range -> 422' ((Call 'POST' "/mentorships/$mid/sessions" $ms @{ scheduled_at = $future; duration_minutes = 10; topic = 'x' }).Status -eq 422)
  Case 'session: stranger mentor -> 404' ((Call 'POST' "/mentorships/$mid/sessions" $m2 @{ scheduled_at = $future; duration_minutes = 30; topic = 'x' }).Status -eq 404)
  Case 'session: investor -> 403' ((Call 'POST' "/mentorships/$mid/sessions" $is @{ scheduled_at = $future; duration_minutes = 30; topic = 'x' }).Status -eq 403)
  $r = Call 'POST' "/mentorships/$mid/sessions" $ms @{ scheduled_at = $future; duration_minutes = 45; topic = 'Pricing review' }
  Case 'session: mentor creates a future session' ($r.Status -eq 201 -and $r.Json.status -eq 'scheduled' -and $r.Json.duration_minutes -eq 45 -and $r.Json.viewer_role -eq 'mentor') "$($r.Text)"
  $sess1 = $r.Json.id
  Case 'session: stranger cannot cancel (404)' ((Call 'PATCH' "/sessions/$sess1" $m2 @{ action = 'cancel' }).Status -eq 404)
  Case 'session: complete before it started -> 409' ((Call 'PATCH' "/sessions/$sess1" $ms @{ action = 'complete' }).Status -eq 409)
  Case 'session: founder cannot complete -> 403' ((Call 'PATCH' "/sessions/$sess1" $fs @{ action = 'complete' }).Status -eq 403)
  $r = Call 'PATCH' "/sessions/$sess1" $fs @{ action = 'cancel' }
  Case 'session: founder cancels' ($r.Status -eq 200 -and $r.Json.status -eq 'cancelled')
  Case 'session: cancelled session cannot be cancelled again -> 409' ((Call 'PATCH' "/sessions/$sess1" $fs @{ action = 'cancel' }).Status -eq 409)
  $soon = Iso (Get-Date).AddSeconds(7)
  $r = Call 'POST' "/mentorships/$mid/sessions" $fs @{ scheduled_at = $soon; duration_minutes = 30; topic = 'Store onboarding' }
  Case 'session: founder schedules one a few seconds ahead' ($r.Status -eq 201) "$($r.Text)"
  $sess2 = $r.Json.id
  $r = Call 'POST' "/mentorships/$mid/sessions" $ms @{ scheduled_at = (Iso (Get-Date).AddDays(5)); duration_minutes = 60; topic = 'Hiring plan' }
  $sess3 = $r.Json.id
  Start-Sleep -Seconds 9
  $r = Call 'PATCH' "/sessions/$sess2" $ms @{ action = 'complete'; notes = 'Agreed on a two-step onboarding.' }
  Case 'session: mentor completes after the start time with notes' ($r.Status -eq 200 -and $r.Json.status -eq 'completed' -and $r.Json.notes -match 'two-step') "$($r.Text)"
  $r = Call 'GET' '/sessions?upcoming=true' $fs
  Case 'sessions: upcoming list holds the scheduled one' ($r.Status -eq 200 -and @($r.Json.items | Where-Object { $_.id -eq $sess3 }).Count -eq 1 -and @($r.Json.items | Where-Object { $_.id -eq $sess2 }).Count -eq 0)
  $r = Call 'GET' '/sessions?status=cancelled' $ms
  Case 'sessions: status filter' ($r.Status -eq 200 -and $r.Json.total -ge 1)
  Case 'sessions: stranger mentor sees none' ((Call 'GET' '/sessions' $m2).Json.total -eq 0)
  $r = Call 'GET' '/dashboard' $fs
  Case 'founder dashboard: sessions metric and upcoming list are real' ($r.Json.metrics.mentorship_sessions -eq 1 -and @($r.Json.upcoming_sessions).Count -ge 1 -and $r.Json.upcoming_sessions[0].counterpart.full_name -eq 'Flow Mentor')
  $r = Call 'GET' '/dashboard' $ms
  Case 'mentor dashboard: counts are real' ($r.Json.available -eq $true -and $r.Json.active_mentees -eq 1 -and $r.Json.sessions_completed -eq 1 -and $r.Json.pending_requests -eq 0)

  # mentor messaging, then end the mentorship
  Case 'message: mentor to founder 201' ((Call 'POST' '/messages' $ms @{ recipient_id = $founderId; body = 'Welcome aboard.' }).Status -eq 201)
  $r = Call 'PATCH' "/mentorships/$mid" $fs @{ action = 'end' }
  Case 'mentorship: founder ends it' ($r.Status -eq 200 -and $r.Json.status -eq 'ended')
  Case 'mentorship ended: mentor loses access (404)' ((Call 'GET' "/mentor/startups/$sid" $ms).Status -eq 404)
  Case 'mentorship ended: mentor loses roadmap read and edit (404)' ((Call 'GET' "/startups/$sid/roadmap" $ms).Status -eq 404 -and (Call 'PATCH' "/milestones/$($m2s.id)" $ms @{ status = 'todo' }).Status -eq 404)
  Case 'mentorship ended: search no longer finds it' (@((Call 'GET' "/search?q=$uq" $ms).Json.startups).Count -eq 0)
  Case 'mentorship ended: feedback now 404 for the mentor' ((Call 'GET' "/startups/$sid/feedback" $ms).Status -eq 404)
  $r = Call 'GET' '/sessions?status=cancelled' $ms
  Case 'mentorship ended: future sessions were cancelled' (@($r.Json.items | Where-Object { $_.id -eq $sess3 }).Count -eq 1)
  $r = Call 'GET' '/mentorships' $ms
  $me = $r.Json.items | Where-Object { $_.id -eq $mid }
  Case 'mentorship ended: mentor item has no startup id' ($me.status -eq 'ended' -and $null -eq $me.startup_id)
  Case 'mentorship ended: messaging is read_only (409), thread readable' ((Call 'POST' '/messages' $ms @{ recipient_id = $founderId; body = 'Still here?' }).Status -eq 409 -and (Call 'GET' "/messages/threads/$founderId" $ms).Json.can_send -eq $false)
  $r = Call 'POST' '/mentorships' $fs @{ startup_id = $sid; mentor_id = $mentorId; goal = 'Restart the mentorship.' }
  Case 'mentorship: re-request after ended resets to pending' ($r.Status -eq 201 -and $r.Json.id -eq $mid -and $r.Json.status -eq 'pending')
  $r = Call 'PATCH' "/mentorships/$mid" $fs @{ action = 'withdraw' }
  Case 'mentorship: founder withdraws a pending request' ($r.Status -eq 200 -and $r.Json.status -eq 'withdrawn')

  # notifications for every event
  $fn = Call 'GET' '/notifications?limit=50' $fs
  $ft = Types $fn
  foreach ($t in 'connection_accepted','mentorship_accepted','session_scheduled','session_completed','feedback_received','message_received') {
    Case "notification event for the founder: $t" ($ft -contains $t) "types: $($ft -join ',')"
  }
  $mnn = Types (Call 'GET' '/notifications?limit=50' $ms)
  foreach ($t in 'mentorship_requested','session_cancelled','mentorship_ended') { Case "notification event for the mentor: $t" ($mnn -contains $t) "types: $($mnn -join ',')" }
  $inn = Types (Call 'GET' '/notifications?limit=50' $is)
  foreach ($t in 'connection_requested','connection_ended','connection_declined','startup_match') { Case "notification event for the investor: $t" ($inn -contains $t) "types: $($inn -join ',')" }
  Case 'no notification carries an email address' (-not ((Call 'GET' '/notifications?limit=50' $is).Text -match 'example\.com') -and -not ($fn.Text -match 'example\.com'))

  # cleanup of the second startup
  Case 'delete second startup 204' ((Call 'DELETE' "/startups/$sidB" $fs).Status -eq 204)

  # notifications: created by change-password
  $r = Call 'GET' '/notifications/unread-count' $fs
  $before = $r.Json.count
  $newPw = 'Changed-Passw0rd9'
  $r = Call 'POST' '/auth/change-password' $fs @{ current_password = 'wrong-Passw0rd1'; new_password = $newPw }
  Case 'change-password wrong current -> 400 INVALID_CREDENTIALS' ($r.Status -eq 400 -and (Code $r) -eq 'INVALID_CREDENTIALS')
  $r = Call 'POST' '/auth/change-password' $fs @{ current_password = $pw; new_password = 'short' }
  Case 'change-password weak new -> 422' ($r.Status -eq 422)
  $r = Call 'POST' '/auth/change-password' $fs @{ current_password = $pw; new_password = $newPw }
  Case 'change-password 200 and stays signed in' ($r.Status -eq 200)
  $r = Call 'GET' '/auth/me' $fs
  Case 'session still valid after change-password' ($r.Status -eq 200)
  $pw = $newPw
  $r = Call 'GET' '/notifications/unread-count' $fs
  Case 'notification created (unread count +1)' ($r.Json.count -eq ($before + 1)) "before $before after $($r.Json.count)"
  $r = Call 'GET' '/notifications?unread_only=true' $fs
  $nid = $r.Json.items[0].id
  Case 'notification list unread_only' ($r.Status -eq 200 -and $r.Json.items.Count -ge 1 -and $r.Json.items[0].type -eq 'password_changed')
  $r = Call 'POST' "/notifications/$nid/read" $f2
  Case 'notification of another user -> 404' ($r.Status -eq 404)
  $r = Call 'POST' "/notifications/$nid/read" $fs
  Case 'notification marked read' ($r.Status -eq 200 -and $null -ne $r.Json.read_at)
  $r = Call 'GET' '/notifications/unread-count' $fs
  Case 'unread count back to previous' ($r.Json.count -eq $before)
  $r = Call 'POST' '/notifications/read-all' $fs
  Case 'read-all 200' ($r.Status -eq 200)

  # forgot / reset password
  $fp = NewSession
  $r = Call 'POST' '/auth/forgot-password' $fp @{ email = "nobody.$stamp@example.com" }
  Case 'forgot (unknown email) 202 same body' ($r.Status -eq 202 -and $r.Json.delivery -eq 'backend_log' -and $r.Json.status -eq 'accepted')
  $r = Call 'POST' '/auth/forgot-password' $fp @{ email = $fEmail }
  Case 'forgot (known email) 202 backend_log' ($r.Status -eq 202 -and $r.Json.delivery -eq 'backend_log')
  Start-Sleep -Milliseconds 800
  $line = Get-Content "$root/backend/logs/app.log" -ErrorAction SilentlyContinue | Where-Object { $_ -match "PASSWORD RESET LINK for $([regex]::Escape($fEmail))" } | Select-Object -Last 1
  $token = $null
  if ($line -match 'reset-password#token=(\S+)') { $token = $Matches[1] }
  Case 'reset link read from backend log' ([bool]$token)
  $r = Call 'POST' '/auth/reset-password' $fp @{ token = 'x' * 30; new_password = 'Another-Passw0rd1' }
  Case 'reset with wrong token -> 400 RESET_TOKEN_INVALID' ($r.Status -eq 400 -and (Code $r) -eq 'RESET_TOKEN_INVALID')
  $r = Call 'POST' '/auth/reset-password' $fp @{ token = $token; new_password = 'weak' }
  Case 'reset weak password -> 422 (token not consumed)' ($r.Status -eq 422)
  $resetPw = 'Reset-Passw0rd77'
  $r = Call 'POST' '/auth/reset-password' $fp @{ token = $token; new_password = $resetPw }
  Case 'reset-password 204' ($r.Status -eq 204) "status $($r.Status) $($r.Text)"
  $r = Call 'POST' '/auth/reset-password' $fp @{ token = $token; new_password = 'Reset-Passw0rd88' }
  Case 'token reuse -> 400 RESET_TOKEN_INVALID' ($r.Status -eq 400 -and (Code $r) -eq 'RESET_TOKEN_INVALID')
  $r = Call 'POST' '/auth/login' (NewSession) @{ email = $fEmail; password = $pw }
  Case 'old password fails after reset' ($r.Status -eq 401)
  $ns = NewSession
  $r = Call 'POST' '/auth/login' $ns @{ email = $fEmail; password = $resetPw }
  Case 'new password logs in' ($r.Status -eq 200)
  $r = Call 'POST' '/auth/refresh' $fs
  Case 'old session refresh revoked by reset' ($r.Status -eq 401)
  $r = Call 'GET' '/notifications?unread_only=true' $ns
  Case 'password_changed notification after reset' ($r.Status -eq 200 -and $r.Json.items.Count -ge 1)
  $pwText = "$($r.Text)"
  Case 'no token in log of notifications' (-not ($pwText -match [regex]::Escape("$token")))

  # cleanup via delete
  $r = Call 'DELETE' "/startups/$sid" $ns
  Case 'delete startup 204' ($r.Status -eq 204)
  $r = Call 'GET' "/startups/$sid/ai/swot" $ns
  Case 'reports are gone with the deleted startup (404)' ($r.Status -eq 404)

  # ---- AI rate limit: restart the server with AI_RATE_LIMIT_PER_MIN=2 (resets the in-process limiters) ----
  Stop-Process -Id $srv.Id -Force -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 2
  $srv = Start-Api 2
  if ($null -eq $srv) { Case 'server restart with AI_RATE_LIMIT_PER_MIN=2' $false } else {
    $rl = NewSession
    $r = Call 'POST' '/auth/register' $rl @{ email = "flow.limit.$stamp@example.com"; password = $pw; full_name = 'Limit Founder'; role = 'entrepreneur' }
    $startup2 = $startup.Clone(); $startup2.name = "Flow Limit $stamp"
    $r = Call 'POST' '/startups' $rl $startup2
    $lid = $r.Json.id
    $r = Call 'POST' "/startups/$lid/ai/validation" $rl
    Case 'rate limit: call 1 allowed' ($r.Status -eq 200) "status $($r.Status)"
    $r = Call 'POST' "/startups/$lid/ai/swot" $rl
    Case 'rate limit: call 2 allowed' ($r.Status -eq 200) "status $($r.Status)"
    $r = Call 'POST' "/startups/$lid/ai/market" $rl
    $ra = "$($r.Headers['Retry-After'])"
    Case 'AI rate limit -> 429 RATE_LIMITED with Retry-After' ($r.Status -eq 429 -and (Code $r) -eq 'RATE_LIMITED' -and $ra -ne '') "status $($r.Status) retry '$ra'"
    $r = Call 'GET' "/startups/$lid/ai/validation" $rl
    Case 'reading stored output is not rate limited' ($r.Status -eq 200)
  }
}
finally {
  Stop-Process -Id $srv.Id -Force -ErrorAction SilentlyContinue
  Remove-Item "$logs/uvicorn.pid" -ErrorAction SilentlyContinue
  Log "server stopped"
}
if ($script:fail -eq 0) { Log 'RESULT: ALL CASES OK'; exit 0 } else { Log "RESULT: $($script:fail) FAILED"; exit 1 }
