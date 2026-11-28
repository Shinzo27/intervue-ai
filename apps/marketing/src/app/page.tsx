import { Cta } from "@/components/site/cta";
import { Faq } from "@/components/site/faq";
import { Footer } from "@/components/site/footer";
import { Hero } from "@/components/site/hero";
import { HowItWorks } from "@/components/site/how-it-works";
import { HumanInTheLoop } from "@/components/site/human-in-the-loop";
import { Navbar } from "@/components/site/navbar";
import { Pricing } from "@/components/site/pricing";
import { ProductTour } from "@/components/site/product-tour";
import { Proof } from "@/components/site/proof";
import { MotionProvider } from "@/components/site/reveal";
import { Security } from "@/components/site/security";

export default function Home() {
  return (
    <MotionProvider>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-md"
      >
        Skip to content
      </a>
      <Navbar />
      <main id="main">
        <Hero />
        <Proof />
        <HowItWorks />
        <HumanInTheLoop />
        <ProductTour />
        <Security />
        <Pricing />
        <Faq />
        <Cta />
      </main>
      <Footer />
    </MotionProvider>
  );
}
