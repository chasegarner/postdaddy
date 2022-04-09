import * as React from "react";
import { Footer } from "../components/Footer";
import { Cta } from "./Cta";
import { Features } from "./Features";
import { Hero } from "./Hero";
import { Pricing } from "./Pricing";

export function Home() {
  return (
    <>
      <Hero></Hero>
      <Features></Features>
      <Pricing></Pricing>
      <Cta></Cta>
      <Footer></Footer>
    </>
  );
}

export default Home;
