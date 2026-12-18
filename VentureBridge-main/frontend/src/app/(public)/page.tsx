import { Hero } from "@/components/marketing/hero";
import {
  AnalysisShowcase,
  FeatureCards,
  FinalCta,
  ForEntrepreneurs,
  ForInvestors,
  HowItWorks,
  Mentorship,
} from "@/components/marketing/sections";

export default function LandingPage() {
  return (
    <>
      <Hero />
      <FeatureCards />
      <HowItWorks />
      <AnalysisShowcase />
      <ForEntrepreneurs />
      <ForInvestors />
      <Mentorship />
      <FinalCta />
    </>
  );
}
