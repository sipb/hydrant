import type { IconType } from "react-icons";

import { LuLaptop, LuSkull, LuWandSparkles, LuWaves } from "react-icons/lu";

import type { Flags } from "./class";
import type { PEFlags } from "./pe";

import bioImg from "../assets/bio.gif";
import calc1Img from "../assets/calc1.gif";
import calc2Img from "../assets/calc2.gif";
import chemImg from "../assets/chem.gif";
import cihImg from "../assets/cih.gif";
import cihwImg from "../assets/cihw.gif";
import fallImg from "../assets/fall.gif";
import gradImg from "../assets/grad.gif";
import hassAImg from "../assets/hassA.gif";
import hassEImg from "../assets/hassE.gif";
import hassHImg from "../assets/hassH.gif";
import hassSImg from "../assets/hassS.gif";
import iapImg from "../assets/iap.gif";
import labImg from "../assets/lab.gif";
import nonextImg from "../assets/nonext.gif";
import partlabImg from "../assets/partLab.gif";
import phys1Img from "../assets/phys1.gif";
import phys2Img from "../assets/phys2.gif";
import repeatImg from "../assets/repeat.gif";
import restImg from "../assets/rest.gif";
import springImg from "../assets/spring.gif";
import summerImg from "../assets/summer.gif";
import underImg from "../assets/under.gif";

/** Flag images that need inverting in dark mode. */
export const DARK_IMAGES: (keyof Flags)[] = [
  "calc1",
  "calc2",
  "chem",
  "cih",
  "cihw",
  "iap",
  "repeat",
  "rest",
];

const flagImages: { [k in keyof Flags]?: string } = {
  nonext: nonextImg,
  under: underImg,
  grad: gradImg,
  fall: fallImg,
  iap: iapImg,
  spring: springImg,
  summer: summerImg,
  repeat: repeatImg,
  bio: bioImg,
  calc1: calc1Img,
  calc2: calc2Img,
  chem: chemImg,
  lab: labImg,
  partLab: partlabImg,
  phys1: phys1Img,
  phys2: phys2Img,
  rest: restImg,
  hassH: hassHImg,
  hassA: hassAImg,
  hassS: hassSImg,
  hassE: hassEImg,
  cih: cihImg,
  cihw: cihwImg,
};

export const getFlagImg = (flag: keyof Flags): string => {
  return flagImages[flag] ?? "";
};

/** PE flags shown as icons, with filter labels and tooltip descriptions. */
export const PE_ICON_FLAGS: {
  flag: keyof PEFlags;
  label: string;
  description: string;
  icon: IconType;
}[] = [
  {
    flag: "wellness",
    label: "Wellness Wizard",
    description: "Wellness Wizard eligible",
    icon: LuWandSparkles,
  },
  {
    flag: "pirate",
    label: "Pirate Certificate",
    description: "Pirate Certificate eligible",
    icon: LuSkull,
  },
  {
    flag: "swim",
    label: "Swim GIR",
    description: "Satisfies swim GIR",
    icon: LuWaves,
  },
  {
    flag: "remote",
    label: "Remote",
    description: "Remote class",
    icon: LuLaptop,
  },
];
