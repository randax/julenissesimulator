import { part, type ModelPart, type Vec3 } from "./geometry.ts";
import type { Cast } from "./assets.ts";
export interface PassengerRig {
  root: ModelPart;
  head: ModelPart;
  torso: ModelPart;
  leftArm: ModelPart;
  rightArm: ModelPart;
  scarf?: ModelPart;
  scarfLinks: ModelPart[];
  curls: ModelPart;
  eyes: ModelPart;
  brows: ModelPart;
  smile: ModelPart;
  lids: ModelPart;
}

export function createPassenger(
  cast: Cast,
  name: "julius" | "helper",
): PassengerRig {
  const get = (key: string) => cast(name + "." + key);
  const torso = get("torso"),
    head = get("head"),
    leftArm = get("leftArm"),
    rightArm = get("rightArm");
  const eyes = get("eyes"),
    brows = get("brows"),
    lids = get("lids"),
    curls = get("curls"),
    smile = get("smile");
  const position: Vec3 = torso.position;
  torso.position = [0, 0, 0];
  head.children.push(smile, lids, eyes, brows, curls);
  torso.children.push(head, leftArm, rightArm);
  const scarf = name === "helper" ? get("scarf") : undefined;
  const scarfLinks: ModelPart[] = [];
  if (scarf) {
    torso.children.push(scarf);
    for (let i = 0; i < 7; i++) {
      const link = get("scarf" + i);
      (scarfLinks.at(-1) ?? scarf).children.push(link);
      scarfLinks.push(link);
    }
  }
  return {
    root: part(null, position, [torso]),
    torso,
    head,
    leftArm,
    rightArm,
    eyes,
    brows,
    lids,
    curls,
    smile,
    scarf,
    scarfLinks,
  };
}
