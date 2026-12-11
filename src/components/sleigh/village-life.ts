import { MeshBuilder, colour, part, type ModelPart } from "./geometry.ts";
import type { DeliveryTarget } from "./houses.ts";
import { LAUNCH_APPROACH } from "./route.ts";
import { pathCenter, terrainHeight, valleyCenter } from "./terrain.ts";

const wool = colour(0xf6e7c6),
  leather = colour(0x442a24);
const brass = colour(0xe6ae53),
  berry = colour(0xa3262f);
const tau = Math.PI * 2;

function villager(tint: number) {
  const coat = colour(tint);
  const body = new MeshBuilder();
  for (const side of [-1, 1]) {
    body.rod([side * 0.19, 0.16, 0], [side * 0.17, 0.78, 0], 0.127, leather, 7);
    body.ellipsoid(
      [side * 0.19, 0.12, 0.055],
      [0.16, 0.13, 0.23],
      leather,
      8,
      5,
    );
  }
  body.cone([0, 1, 0], 0.45, 0.98, coat, 12, 0.29);
  body.cone([0, 0.56, 0], 0.46, 0.09, wool, 12, 0.45);
  body.ellipsoid([0, 1.48, 0], [0.36, 0.13, 0.33], brass);
  body.ellipsoid([0, 1.76, 0], [0.29, 0.32, 0.29], colour(0xe4b18b));
  body.cone([0, 2.12, 0], 0.34, 0.52, coat, 12, 0.06);
  body.ellipsoid([0, 2.39, 0], [0.11, 0.11, 0.11], wool, 8, 5);
  body.ellipsoid([0, 1.93, 0], [0.36, 0.1, 0.35], wool);
  for (const side of [-1, 1])
    body.ellipsoid([side * 0.1, 1.8, 0.275], [0.03, 0.04, 0.03], leather, 6, 4);
  for (let i = 0; i < 3; i++)
    body.ellipsoid(
      [0, 0.86 + i * 0.2, 0.4 - i * 0.032],
      [0.04, 0.04, 0.04],
      brass,
      6,
      4,
    );
  body.rod([-0.25, 1.34, 0], [-0.52, 0.86, 0.08], 0.135, coat, 8);
  body.ellipsoid([-0.52, 0.84, 0.08], [0.14, 0.17, 0.14], wool, 8, 5);
  const arm = new MeshBuilder();
  arm.rod([0, 0, 0], [0.25, 0.29, 0], 0.14, coat, 8);
  arm.rod([0.25, 0.29, 0], [0.26, 0.63, 0.04], 0.125, coat, 8);
  arm.ellipsoid([0.26, 0.67, 0.04], [0.135, 0.18, 0.13], wool, 8, 5);
  return part(body.build(), [0, 0, 0], [part(arm.build(), [0.23, 1.33, 0])]);
}

function fox() {
  const orange = colour(0xc15028),
    body = new MeshBuilder();
  body.ellipsoid([0, 0.66, 0], [0.74, 0.33, 0.31], orange);
  body.ellipsoid([0.56, 0.93, 0], [0.36, 0.33, 0.32], orange);
  body.ellipsoid([0.78, 0.85, 0], [0.29, 0.17, 0.2], wool);
  body.ellipsoid([1.05, 0.88, 0], [0.07, 0.07, 0.09], leather, 6, 4);
  body.rod([-0.48, 0.67, 0], [-1.36, 0.88, 0], 0.16, orange, 9, 0.23);
  body.rod([-1.36, 0.88, 0], [-1.72, 1.1, 0], 0.23, wool, 9, 0.035);
  for (const side of [-1, 1]) {
    body.cone([0.45, 1.24, side * 0.19], 0.16, 0.43, orange, 6);
    body.ellipsoid(
      [0.75, 1.03, side * 0.22],
      [0.04, 0.055, 0.04],
      leather,
      6,
      4,
    );
  }
  const leg = new MeshBuilder()
    .rod([0, 0, 0], [0, -0.48, 0], 0.1, leather, 6, 0.055)
    .build();
  const feet = [-1, 1].flatMap((side) =>
    [-1, 1].map((end) => part(leg, [end * 0.42, 0.49, side * 0.16])),
  );
  return part(body.build(), [0, 0, 0], feet);
}

function courier() {
  const hull = new MeshBuilder();
  hull.box([0, 0.9, 0], [4.8, 1.3, 2.6], berry);
  hull.box([-1.95, 1.83, 0], [0.65, 1.04, 2.57], berry);
  hull.ellipsoid([-0.97, 2, 0], [0.97, 1.01, 0.91], colour(0xa5754e));
  hull.ellipsoid([0.92, 2, 0], [0.56, 0.95, 0.64], colour(0x195448));
  hull.ellipsoid([0.97, 2.91, 0], [0.42, 0.47, 0.43], wool);
  hull.cone([0.96, 3.5, 0], 0.51, 0.84, berry);
  for (const side of [-1, 1]) {
    const z = side * 1.24;
    hull.rod([-2.73, -0.23, z], [2.67, -0.23, z], 0.11, brass);
    hull.rod([2.67, -0.23, z], [3.35, 0.67, z], 0.11, brass);
    hull.rod([-2.35, 1.61, z], [2.35, 1.61, z], 0.09, brass);
    hull.ellipsoid([2.28, 1.82, z], [0.23, 0.35, 0.23], brass, 8, 5, 2.8);
    for (const x of [-1.63, 1.63])
      hull.rod([x, -0.23, z], [x, 0.58, z], 0.1, brass);
    hull.rod([2, 1.37, z], [8.5, 1.12, z], 0.055, leather);
    hull.ellipsoid([8.3, 1.12, z], [1.4, 0.67, 0.55], leather);
    hull.rod([9, 1.15, z], [9.6, 2.52, z], 0.46, leather, 8, 0.32);
    hull.ellipsoid([9.9, 2.55, z], [0.65, 0.4, 0.38], leather);
    for (const sign of [-1, 1]) {
      hull.rod(
        [9.4, 2.76, z],
        [8.98, 3.98, z + sign * 0.57],
        0.083,
        brass,
        5,
        0.025,
      );
      hull.rod(
        [9.2, 3.35, z + sign * 0.26],
        [9.55, 3.8, z + sign * 0.53],
        0.068,
        brass,
        5,
        0.02,
      );
      hull.rod(
        [8.3 + sign * 0.77, 0.99, z],
        [8.3 + sign * 1.42, -0.48, z],
        0.15,
        leather,
        6,
        0.075,
      );
    }
  }
  return part(hull.build());
}

/** A mail sledge runs on the packed lane, pulled by two independently trotting dogs. */
function mailSledge() {
  const hull = new MeshBuilder();
  const spruce = colour(0x28504b);
  for (const side of [-1,1]) {
    const x=side*.83;
    hull.rod([x, .12, 2.3],[x,.12,-2.35],.095,leather,6);
    hull.rod([x,.12,-2.35],[x,.65,-2.95],.095,brass,6);
    for(const z of [-1.55,1.55]) hull.rod([x,.12,z],[x,.85,z],.085,brass,6);
    hull.rod([x,1.12,-1.7],[side*.85,.85,-5.8],.035,leather,5);
    hull.box([x,1.1,0],[.18,.85,3.8],spruce);
    hull.box([x,1.6,0],[.22,.16,3.95],brass);
    hull.ellipsoid([x,1.72,-1.62],[.16,.29,.16],colour(0xffcb74),7,4,2.2);
  }
  hull.box([0,.72,0],[1.84,.28,3.9],leather);
  hull.box([0,1.24,1.16],[1.56,.95,1.3],berry);
  hull.box([0,1.74,1.16],[.12,.07,1.32],brass);
  hull.box([0,1.74,1.16],[1.6,.07,.12],brass);
  hull.ellipsoid([0,1.65,-.72],[.55,.92,.53],colour(0x395773),9,6);
  hull.ellipsoid([0,2.58,-.72],[.39,.43,.38],wool,9,6);
  hull.cone([0,3.01,-.72],.46,.64,berry,8,.15);
  hull.ellipsoid([0,3.38,-.72],[.17,.15,.17],wool,6,4);
  const dog=new MeshBuilder();
  const fur=colour(0x5d554c);
  dog.ellipsoid([0,.72,0],[.29,.34,.72],fur,8,5);
  dog.ellipsoid([0,.96,-.58],[.25,.32,.33],wool,8,5);
  dog.ellipsoid([0,.87,-.86],[.16,.14,.24],fur,7,4);
  dog.rod([0,.73,.52],[0,1.09,1],.09,wool,5,.14);
  dog.rod([0,1.09,1],[0,1.24,.7],.14,wool,5,.05);
  for (const side of [-1,1]) {
    dog.cone([side*.15,1.27,-.55],.12,.36,fur,5,.008);
    dog.rod([side*.31,.56,-.31],[side*.25,1,-.04],.05,berry,5);
  }
  const body=dog.build(), foot=new MeshBuilder()
    .rod([0,0,0],[0,-.54,0],.082,wool,6,.058)
    .ellipsoid([0,-.54,-.045],[.09,.07,.14],leather,6,4).build();
  return part(hull.build(),[0,0,0],[-1,1].map(side=>part(body,[side*.83,0,-5.9],
    [-1,1].flatMap(x=>[-1,1].map(z=>part(foot,[x*.16,.58,z*.39]))))));
}

function ravens() {
  const black=colour(0x20293a), body=new MeshBuilder(), wing=new MeshBuilder();
  body.ellipsoid([0,0,0],[.18,.2,.51],black,8,4);
  body.ellipsoid([0,.12,-.37],[.16,.18,.18],black,7,4);
  body.rod([0,.13,-.47],[0,.11,-.77],.08,leather,5,.02);
  body.triangle([0,0,.3],[-.22,.06,.87],[.22,.06,.87],black);
  wing.quad([0,0,-.22],[.6,.18,-.36],[1.12,.07,-.08],[.16,0,.32],black);
  for(let i=0;i<5;i++)wing.triangle([.6,.18,-.36],[1.32-i*.09,.03,.02+i*.12],[.54,.08,.19],black);
  const wingMesh=wing.build(), bodyMesh=body.build();
  return Array.from({length:5},()=>part(bodyMesh,[0,0,0],[part(wingMesh),part(wingMesh)]));
}

/** Positions use absolute world coordinates until the last renderer translation. */
export function createVillageLife() {
  const villagers = [0xaa2630, 0x245950, 0x555881, 0xa76b2d].map(villager);
  const mail=mailSledge(), birds=ravens();
  const animal = fox(),
    passing = courier();
  const visible: ModelPart[] = [];
  return {
    update(
      time: number,
      distance: number,
      origin: number,
      targets: readonly DeliveryTarget[],
      served: Record<string, { distance: number }>,
      seed: number,
    ): ModelPart[] {
      visible.length = 0;
      const worldZ = LAUNCH_APPROACH - distance;
      let count = 0;
      for (const house of targets) {
        if (house.z > worldZ + 35 || house.z < worldZ - 300) continue;
        const person = villagers[count++];
        const x = house.x + Math.sin(house.yaw) * (house.depth / 2 + 4);
        const z = house.z + Math.cos(house.yaw) * (house.depth / 2 + 4);
        const happy = (served[house.id]?.distance ?? Infinity) <= 10;
        const phase = time * (happy ? 8 : 4) + house.localId * 2.7;
        person.position = [
          x,
          terrainHeight(x, z) +
            (happy ? 0.18 * Math.abs(Math.sin(phase * 0.5)) : 0),
          z + origin,
        ];
        person.rotation[1] = Math.atan2(valleyCenter(worldZ) - x, worldZ - z);
        person.children[0].rotation[2] =
          (happy ? 0.7 : 0.39) * Math.sin(phase) - 0.21;
        visible.push(person);
        if (count === villagers.length) break;
      }
      // Each crossing has a fixed place in the landscape. Avoid tying wildlife speed to flight.
      const crossing =
        Math.floor((distance + 25) / 340) * 340 +
        185 +
        Math.sin(seed + Math.floor((distance + 25) / 340)) * 44;
      const z = LAUNCH_APPROACH - crossing;
      const phase = time * 0.19 + (seed % 37) + crossing;
      const x = valleyCenter(z) + Math.sin(phase) * 38;
      animal.position = [
        x,
        terrainHeight(x, z) + 0.1 * Math.abs(Math.sin(time * 10)),
        z + origin,
      ];
      animal.rotation[1] = Math.cos(phase) < 0 ? Math.PI : 0;
      animal.children.forEach((leg, i) => {
        leg.rotation[2] =
          Math.sin(time * 10 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.65;
      });
      visible.push(animal);
      // World-space spacing keeps the same couriers in view through turns and pauses.
      const mailTravel = time * 7.5 + (seed % 101);
      const mailProgress = Math.ceil((distance - 60 - mailTravel) / 525) * 525 + mailTravel;
      if (mailProgress > 270 && mailProgress - distance < 400) {
        const depth = LAUNCH_APPROACH - mailProgress;
        const lane = (z:number) => pathCenter(z)-2;
        const roadX = lane(depth), y = terrainHeight(roadX, depth);
        mail.position=[roadX,y+.12,depth+origin];
        mail.rotation[1]=Math.atan2(lane(depth+1)-lane(depth-1),2);
        mail.rotation[0]=Math.atan2(terrainHeight(lane(depth-1),depth-1)-terrainHeight(lane(depth+1),depth+1),2);
        mail.children.forEach((dog,index)=>{
          const beat=time*12+index*1.5;
          dog.position[1]=Math.abs(Math.sin(beat))*.095;
          dog.children.forEach((leg,i)=>{leg.rotation[0]=Math.sin(beat+(i===0||i===3?0:Math.PI))*.62;});
        });
        visible.push(mail);
      }
      const flockTravel=distance+time*9+Math.abs(seed%127);
      const flightIndex=Math.floor(flockTravel/760);
      const ahead=635-(flockTravel-flightIndex*760);
      if (ahead>-45 && ahead<550) {
        const depth=worldZ-ahead;
        const transversal=Math.sin(time*.12+flightIndex)*72;
        birds.forEach((bird,i)=>{
          const t=time*5+i*.72;
          bird.position=[valleyCenter(depth)+transversal+(i%2?1:-1)*i*2.4,
            42+Math.sin(t*.27)*2.8+i*.78,depth+origin-i*3.6];
          bird.rotation[1]=Math.PI+Math.atan2(8.64*Math.cos(time*.12+flightIndex),9);
          bird.children[0].rotation[2]=Math.sin(t)*.61;
          bird.children[1].rotation[1]=Math.PI;
          bird.children[1].rotation[2]=Math.sin(t)*.61;
          visible.push(bird);
        });
      }
      const cycle = Math.floor(time / 25),
        t = (time % 25) / 25;
      if (t > 0.06 && t < 0.94) {
        const side = (cycle + seed) % 2 === 0 ? 1 : -1;
        passing.position = [
          valleyCenter(worldZ - 195) + side * (t - 0.5) * 465,
          83 + Math.sin(t * tau) * 12 + Math.sin(time * 2) * 0.55,
          worldZ - 195 + origin,
        ];
        passing.rotation[1] = side === 1 ? 0 : Math.PI;
        passing.rotation[2] = side * 0.055 * Math.sin(time * 2);
        visible.push(passing);
      }
      return visible;
    },
  };
}
