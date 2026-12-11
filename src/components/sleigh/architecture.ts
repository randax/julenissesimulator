import {
  MeshBuilder,
  colour,
  normalize,
  cross,
  type Colour,
  type Vec3,
} from "./geometry.ts";

const snow = colour(0xdfe7f1);
const snowLight = colour(0xebedf0);
const snowShade = colour(0xc4d2e4);
const wood = colour(0x77503b);
const darkWood = colour(0x483328);
const redPaint = colour(0x984d40);
const carving = colour(0xe1c398);
const gold = colour(0xb8975e);
const glass = colour(0xffab52);

function chain(
  mesh: MeshBuilder,
  points: Vec3[],
  radius: number,
  tint: Colour,
  sides = 7,
) {
  for (let i = 1; i < points.length; i++)
    mesh.rod(points[i - 1], points[i], radius, tint, sides);
}

/** A smooth, irregular snow cornice following the entire edge, not separate snow balls. */
function snowCornice(
  mesh: MeshBuilder,
  points: Vec3[],
  radius: number,
  seed: number,
) {
  const rings = points.map((center, index) => {
    const before = points[Math.max(0, index - 1)],
      after = points[Math.min(points.length - 1, index + 1)];
    const tangent = normalize(
      after.map((value, i) => value - before[i]) as Vec3,
    );
    const u = normalize(
      cross(tangent, Math.abs(tangent[2]) < 0.8 ? [0, 0, 1] : [0, 1, 0]),
    );
    const v = cross(tangent, u),
      r = radius * (1 + 0.1 * Math.sin(index * 0.9 + seed));
    return Array.from({ length: 9 }, (_, side) => {
      const a = (side / 8) * Math.PI * 2;
      const normal = normalize(
        u.map((value, i) => value * Math.cos(a) + v[i] * Math.sin(a)) as Vec3,
      );
      return {
        position: center.map((value, i) => value + normal[i] * r) as Vec3,
        normal,
      };
    });
  });
  for (let index = 0; index < rings.length - 1; index++)
    for (let side = 0; side < 8; side++) {
      const a = rings[index][side],
        b = rings[index + 1][side],
        c = rings[index + 1][side + 1],
        d = rings[index][side + 1];
      mesh.surface(
        a.position,
        d.position,
        c.position,
        [a.normal, d.normal, c.normal],
        snowLight,
      );
      mesh.surface(
        a.position,
        c.position,
        b.position,
        [a.normal, c.normal, b.normal],
        snowLight,
      );
    }
}

function disc(
  mesh: MeshBuilder,
  center: Vec3,
  normal: Vec3,
  radius: number,
  tint: Colour,
  sides = 10,
) {
  const u = normalize(
    cross(normal, Math.abs(normal[1]) < 0.8 ? [0, 1, 0] : [1, 0, 0]),
  );
  const v = cross(normal, u);
  const rim = (angle: number): Vec3 =>
    center.map(
      (value, i) =>
        value + radius * (u[i] * Math.cos(angle) + v[i] * Math.sin(angle)),
    ) as Vec3;
  for (let i = 0; i < sides; i++)
    mesh.triangle(
      center,
      rim((i / sides) * Math.PI * 2),
      rim(((i + 1) / sides) * Math.PI * 2),
      tint,
    );
}

function log(
  mesh: MeshBuilder,
  a: Vec3,
  b: Vec3,
  radius: number,
  tint: Colour,
) {
  mesh.rod(a, b, radius, tint, 10);
  const axis = normalize(b.map((value, i) => value - a[i]) as Vec3);
  for (const [center, direction] of [
    [a, axis.map((value) => -value)],
    [b, axis],
  ] as [Vec3, Vec3][]) {
    disc(mesh, center, direction, radius, colour(0x98734e));
    const grainCenter = center.map(
      (value, index) => value + direction[index] * 0.018,
    ) as Vec3;
    disc(mesh, grainCenter, direction, radius * 0.4, colour(0x7b5a3f), 8);
  }
}

/** A framed pane whose timber lattice has actual depth in front of the glass. */
function windowPane(
  mesh: MeshBuilder,
  center: Vec3,
  width: number,
  height: number,
  side = false,
  outward = 1,
  room = 0,
) {
  const point = (u: number, v: number, depth: number): Vec3 =>
    side
      ? [center[0] + depth * outward, center[1] + v, center[2] + u]
      : [center[0] + u, center[1] + v, center[2] + depth * outward];
  const box = (
    u: number,
    v: number,
    depth: number,
    w: number,
    h: number,
    d: number,
    tint: Colour,
    emission = 0,
  ) =>
    mesh.box(point(u, v, depth), side ? [d, h, w] : [w, h, d], tint, emission);
  box(0, 0, 0, width + 0.8, height + 0.85, 0.25, darkWood);
  // Layer the backlit room behind the timber glazing and gathered curtains.
  const roomLight = [glass, colour(0xffca86), colour(0xffaf5d), colour(0xffdc9d)][room % 4];
  box(0, 0, 0.18, width, height, 0.16, roomLight, 1.12);
  const curtain = [colour(0x8e382e), colour(0x945937), colour(0x526662)][room % 3];
  for (const sign of [-1,1]) {
    const edge = sign * width * .49;
    const corner = sign * width * .24;
    const knot = point(sign * width * .42, -height * .15, .32);
    mesh.triangle(point(edge, height*.49,.33), point(corner,height*.49,.33),knot,curtain,.34);
    mesh.triangle(point(edge, height*.49,.33),knot,point(edge,-height*.49,.33),curtain,.34);
    mesh.triangle(point(edge,-height*.49,.33),knot,point(sign*width*.32,-height*.49,.33),curtain,.34);
  }
  if (room % 2) {
    const cone = (v: number, radius: number) => mesh.triangle(
      point(-radius, v, .29), point(radius, v, .29), point(0,v+height*.37,.29),
      colour(0x55533c),.38);
    cone(-height*.45,width*.28);
    cone(-height*.25,width*.21);
    cone(-height*.08,width*.15);
    box(0,height*.30,.31,.16,.21,.054,colour(0xffdf83),2.7);
  } else {
    for (const i of [-1,0,1]) {
      const h=height*(i===0?.26:.18);
      const u=i*width*.175;
      box(u,-height*.49+h/2,.31,.11,h,.045,colour(0x9a673f));
      mesh.triangle(point(u-.115,-height*.49+h,.34),point(u+.115,-height*.49+h,.34),
        point(u,-height*.49+h+.31,.34),colour(0xfff1b3),2.95);
    }
  }
  for (const x of [-width / 2 - 0.12, width / 2 + 0.12])
    box(x, 0, 0.31, 0.25, height + 0.75, 0.25, carving);
  for (const y of [-height / 2 - 0.15, height / 2 + 0.15])
    box(0, y, 0.31, width + 0.7, 0.3, 0.3, carving);
  const step = width * 0.48;
  // Clip diagonal bars at the frame so the diamond glazing reads from oblique angles.
  for (const direction of [-1, 1])
    for (let offset = -2; offset <= 2; offset++) {
      const c = offset * step;
      const points: [number, number][] = [];
      for (const u of [-width / 2, width / 2]) {
        const v = direction * u + c;
        if (Math.abs(v) <= height / 2 + 0.001) points.push([u, v]);
      }
      for (const v of [-height / 2, height / 2]) {
        const u = (v - c) / direction;
        if (Math.abs(u) < width / 2 - 0.001) points.push([u, v]);
      }
      if (points.length >= 2)
        mesh.rod(
          point(...points[0], 0.4),
          point(...points[1], 0.4),
          0.055,
          darkWood,
          4,
        );
    }
  box(0, 0, 0.44, 0.11, height, 0.1, carving);
  box(0, 0, 0.44, width, 0.11, 0.1, carving);
  box(0, -height / 2 - 0.4, 0.32, width + 1.05, 0.22, 0.95, wood);
  mesh.ellipsoid(
    point(0, -height / 2 - 0.21, 0.38),
    side ? [0.58, 0.25, width * 0.57] : [width * 0.57, 0.25, 0.58],
    snowLight,
    10,
    5,
  );
  box(0, height / 2 + 0.48, 0.18, width + 0.85, 0.16, 0.65, redPaint);
}

function hangingLantern(
  mesh: MeshBuilder,
  x: number,
  y: number,
  z: number,
  scale = 1,
) {
  mesh.box([x, y, z], [0.66 * scale, 1.02 * scale, 0.66 * scale], glass, 1.45);
  for (const side of [-1, 1])
    for (const end of [-1, 1])
      mesh.rod(
        [x + side * 0.38 * scale, y - 0.58 * scale, z + end * 0.38 * scale],
        [x + side * 0.38 * scale, y + 0.58 * scale, z + end * 0.38 * scale],
        0.045 * scale,
        darkWood,
        5,
      );
  mesh.box(
    [x, y - 0.6 * scale, z],
    [0.92 * scale, 0.15 * scale, 0.92 * scale],
    darkWood,
  );
  mesh.cone([x, y + 0.77 * scale, z], 0.72 * scale, 0.42 * scale, darkWood, 8);
  mesh.ellipsoid(
    [x, y + 0.98 * scale, z],
    [0.76 * scale, 0.24 * scale, 0.76 * scale],
    snowLight,
    10,
    5,
  );
  mesh.rod(
    [x, y + 1.03 * scale, z],
    [x, y + 1.6 * scale, z],
    0.06 * scale,
    darkWood,
    5,
  );
}

/** Rounded log walls and sculpted roof snow keep the cottage dimensional at sleigh height. */
export function createCottage(
  width: number,
  depth: number,
  height: number,
  seed: number,
  style = seed,
): Float32Array {
  const mesh = new MeshBuilder();
  const wallHeight = height * 0.51,
    rise = height - wallHeight;
  const halfWidth = width / 2,
    halfDepth = depth / 2;
  const eave = halfWidth + 1.45,
    roofDepth = halfDepth + 1.4;
  const paints = [
    [0x80553d, 0x76503a, 0x895d42, 0x704934],
    [0xa13c31, 0x90352d, 0xac4937, 0x8b342c],
    [0x476a69, 0x4c716f, 0x416564, 0x3d605f],
    [0xb99052, 0xb78947, 0xb28143, 0xc29755],
    [0x704040, 0x773d38, 0x683f3c, 0x82483f],
  ][Math.abs(style) % 5];
  mesh.box([0, wallHeight / 2, 0], [width, wallHeight, depth], darkWood);
  const courses = Math.max(7, Math.round(wallHeight / 1.12));
  const spacing = wallHeight / courses,
    radius = spacing * 0.52;
  const facade = Math.abs(style) % 4;
  if (facade === 1 || facade === 3) {
    // Painted board-and-batten farmhouses and timber-framed mountain inns.
    for (const end of [-1, 1]) {
      for (const sideWall of [false, true]) {
        const length = sideWall ? depth : width;
        const divisions = Math.ceil(length / (facade === 1 ? 1.12 : 2.3));
        const plank = length / divisions;
        for (let i=0; i<divisions; i++) {
          const along = -length/2+(i+.5)*plank;
          const u = end*((sideWall ? halfWidth : halfDepth) + radius * .35);
          const tint = colour(paints[(i+seed)%4]);
          mesh.box(sideWall ? [u, wallHeight/2, along] : [along,wallHeight/2,u],
            sideWall ? [radius*.8,wallHeight,plank-.035] : [plank-.035,wallHeight,radius*.8],tint);
          if (facade===3 && i%3!==0) continue;
          const lip=u+end*radius*.41;
          mesh.box(sideWall ? [lip,wallHeight/2,along-plank/2] : [along-plank/2,wallHeight/2,lip],
            sideWall ? [.14,wallHeight,facade===1?.09:.24] : [facade===1?.09:.24,wallHeight,.14],
            facade===1 ? colour(paints[(i+1)%4]) : darkWood);
        }
      }
      for (const side of [-1,1]) {
        mesh.box([side*halfWidth,wallHeight/2,end*halfDepth],[1,wallHeight,1],facade===1?colour(0xd6c7aa):darkWood);
        if(facade===3){
          const face=end*(halfDepth+radius*.88);
          mesh.rod([side*halfWidth,wallHeight-.3,face],[side*width*.33,wallHeight*.76,face],.24,darkWood,5);
          mesh.rod([side*halfWidth,.4,face],[side*width*.28,wallHeight*.38,face],.24,darkWood,5);
        }
      }
      for(const height of [.9,wallHeight*.83,wallHeight-.45])
        mesh.box([0,height,end*(halfDepth+radius*.66)],[width+.9,.32,.37],facade===1?colour(0xd6c7aa):darkWood);
    }
  } else for (let course = 0; course < courses; course++) {
    const y = spacing * (course + 0.5);
    const tint = colour(
      paints[(course + seed) % 4],
    );
    for (const side of [-1, 1]) {
      log(
        mesh,
        [-halfWidth - 0.6, y, side * halfDepth],
        [halfWidth + 0.6, y, side * halfDepth],
        radius,
        tint,
      );
      // Alternating projection at corner joints gives a real interlocking log silhouette.
      mesh.rod(
        [side * halfWidth, y, -halfDepth - 0.65],
        [side * halfWidth, y, halfDepth + 0.65],
        radius,
        tint,
        10,
      );
      disc(
        mesh,
        [side * halfWidth, y, halfDepth + 0.66],
        [0, 0, 1],
        radius,
        colour(0x9b7853),
      );
      disc(
        mesh,
        [side * halfWidth, y, -halfDepth - 0.66],
        [0, 0, -1],
        radius,
        colour(0x9b7853),
      );
    }
  }
  mesh.box([0, 0.28, 0], [width + 0.9, 0.55, depth + 0.9], colour(0x737d81));
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? -1 : 1;
    mesh.ellipsoid(
      [side * (halfWidth - 0.4), 0.3, -halfDepth + (i / 8) * depth],
      [0.65, 0.5, 0.85],
      colour(0x7d8586),
      7,
      4,
    );
  }
  // Timber boards fill the steep gable beneath the continuous curved snow roof.
  for (const end of [-1, 1]) {
    const z = end * (halfDepth + 0.08);
    mesh.triangle(
      [-halfWidth, wallHeight, z],
      [halfWidth, wallHeight, z],
      [0, height, z],
      colour(paints[2]),
    );
    for (let x = -halfWidth + 0.5; x < halfWidth; x += 0.7) {
      const top = wallHeight + rise * (1 - Math.abs(x) / halfWidth);
      mesh.box(
        [x, (wallHeight + top) / 2, z + end * 0.08],
        [0.07, Math.max(0.1, top - wallHeight), 0.08],
        darkWood,
      );
    }
    for (const side of [-1, 1]) {
      const bottom: Vec3 = [
        side * (halfWidth + 0.55),
        wallHeight - 0.35,
        z + end * 1.55,
      ];
      const peak: Vec3 = [0, height + 0.3, z + end * 1.55];
      const insideBottom: Vec3 = [
        side * (halfWidth - 0.12),
        wallHeight + 0.22,
        bottom[2],
      ];
      const insidePeak: Vec3 = [0, height - 0.75, peak[2]];
      mesh.quad(bottom, peak, insidePeak, insideBottom, redPaint);
      mesh.rod(bottom, peak, 0.31, redPaint, 8);
      mesh.rod(
        [bottom[0] * 0.93, bottom[1] + 0.15, bottom[2] + end * 0.1],
        [0, peak[1] - 0.4, peak[2] + end * 0.1],
        0.115,
        carving,
        6,
      );
      for (let ornament = 1; ornament < 5; ornament++) {
        const t = ornament / 5;
        const x = bottom[0] * (1 - t),
          y = bottom[1] + (peak[1] - bottom[1]) * t;
        const angle = side * 0.8;
        const loop: Vec3[] = [];
        for (let i = 0; i <= 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          loop.push([
            x + Math.cos(a) * 0.46 + Math.sin(a) * Math.sin(angle) * 0.2,
            y + Math.sin(a) * 0.46,
            z + end * 1.74,
          ]);
        }
        chain(mesh, loop, 0.08, carving, 4);
      }
    }
    // A cream/gold rosette and red carved vines give the attic gable a readable motif.
    const faceZ = z + end * 0.66,
      rosetteY = wallHeight + rise * 0.75,
      rosetteRadius = width * 0.066;
    disc(
      mesh,
      [0, rosetteY, faceZ],
      [0, 0, end],
      rosetteRadius * 1.22,
      redPaint,
      12,
    );
    const star: Vec3[] = [];
    for (let i = 0; i <= 12; i++) {
      const angle = (i / 12) * Math.PI * 2,
        r = i % 2 ? rosetteRadius * 0.42 : rosetteRadius;
      star.push([
        Math.sin(angle) * r,
        rosetteY + Math.cos(angle) * r,
        faceZ + end * 0.06,
      ]);
    }
    chain(mesh, star, 0.08, carving, 5);
    mesh.ellipsoid(
      [0, rosetteY, faceZ + end * 0.13],
      [0.16, 0.16, 0.12],
      gold,
      6,
      4,
    );
    for (const side of [-1, 1]) {
      const vine: Vec3[] = [];
      for (let i = 0; i <= 14; i++) {
        const angle = -1.1 + (i / 14) * Math.PI * 2,
          r = 0.83 * (1 - i / 23);
        vine.push([
          side * (width * 0.17 + Math.cos(angle) * r),
          wallHeight + rise * 0.39 + Math.sin(angle) * r,
          faceZ,
        ]);
      }
      chain(mesh, vine, 0.09, carving, 5);
      mesh.rod(
        [side * width * 0.18, wallHeight + 0.15, faceZ],
        [side * width * 0.18, wallHeight + rise * 0.3, faceZ],
        0.1,
        redPaint,
        6,
      );
    }
    // Two curled ridge finials echo the carved roofs of the reference village.
    for (const side of [-1, 1]) {
      const curl: Vec3[] = [];
      for (let i = 0; i <= 12; i++) {
        const a = -0.5 + (i / 12) * Math.PI * 1.7;
        const r = 0.82 * (1 - i / 18);
        curl.push([
          side * (0.15 + Math.cos(a) * r),
          height + 0.8 + Math.sin(a) * r + (i / 12) * 0.7,
          z + end * 0.38,
        ]);
      }
      mesh.rod([0, height - 0.2, z], curl[0], 0.15, wood, 7);
      chain(mesh, curl, 0.13, wood);
    }
  }
  const roofHeight = (x: number, z: number) => {
    const round = 1.25,
      normalized =
        (Math.sqrt(x * x + round * round) - round) /
        (Math.sqrt(eave * eave + round * round) - round);
    return (
      wallHeight +
      1.25 +
      rise * (1 - normalized) +
      0.65 * Math.sin((Math.PI * x) / eave) ** 2 +
      0.2 * Math.sin(z * 0.45 + seed) +
      0.13 * Math.cos(x * 0.65 + z * 0.2)
    );
  };
  const roofNormal = (x: number, z: number): Vec3 =>
    normalize([
      roofHeight(x - 0.05, z) - roofHeight(x + 0.05, z),
      0.1,
      roofHeight(x, z - 0.05) - roofHeight(x, z + 0.05),
    ]);
  const stepX = (eave * 2) / 24,
    stepZ = (roofDepth * 2) / 9;
  for (let ix = 0; ix < 24; ix++)
    for (let iz = 0; iz < 9; iz++) {
      const x = -eave + ix * stepX,
        nx = x + stepX,
        z = -roofDepth + iz * stepZ,
        nz = z + stepZ;
      const a: Vec3 = [x, roofHeight(x, z), z],
        b: Vec3 = [nx, roofHeight(nx, z), z],
        c: Vec3 = [nx, roofHeight(nx, nz), nz],
        d: Vec3 = [x, roofHeight(x, nz), nz];
      const normals = [
        roofNormal(x, z),
        roofNormal(nx, z),
        roofNormal(nx, nz),
        roofNormal(x, nz),
      ];
      mesh.surface(a, d, c, [normals[0], normals[3], normals[2]], snow);
      mesh.surface(a, c, b, [normals[0], normals[2], normals[1]], snow);
      if (iz === 0 || iz === 8) {
        const aa = iz === 0 ? a : d,
          bb = iz === 0 ? b : c;
        mesh.quad(
          aa,
          bb,
          [bb[0], bb[1] - 1.2, bb[2]],
          [aa[0], aa[1] - 1.2, aa[2]],
          snowShade,
        );
      }
    }
  // Continuous rounded snow edges avoid a regular row of disconnected pillow shapes.
  for (const side of [-1, 1]) {
    const edge: Vec3[] = [];
    for (let i = 0; i <= 12; i++) {
      const z = -roofDepth + (i / 12) * roofDepth * 2;
      edge.push([side * eave, roofHeight(side * eave, z) - 0.24, z]);
    }
    snowCornice(mesh, edge, 0.69, seed + side);
  }
  for (const end of [-1, 1]) {
    const edge: Vec3[] = [];
    for (let i = 0; i <= 24; i++) {
      const x = -eave + (i / 24) * eave * 2,
        z = end * roofDepth;
      edge.push([x, roofHeight(x, z) - 0.12, z]);
    }
    snowCornice(mesh, edge, 0.58, seed + end * 3);
  }
  for (const end of [-1, 1])
    for (const side of [-1, 1])
      windowPane(
        mesh,
        [
          side * width * 0.265,
          wallHeight * 0.6,
          end * (halfDepth + radius + 0.12),
        ],
        width * 0.205,
        wallHeight * 0.31,
        false,
        end,
        style + (side+1)/2 + (end+1),
      );
  for (const side of [-1, 1])
    windowPane(
      mesh,
      [side * (halfWidth + radius + 0.17), wallHeight * 0.59, -depth * 0.15],
      depth * 0.2,
      wallHeight * 0.3,
      true,
      side,
      style + (side+1)/2,
    );
  windowPane(
    mesh,
    [0, wallHeight + rise * 0.36, halfDepth + 0.22],
    width * 0.13,
    rise * 0.3,
  );
  // Front door, carved arch and snow-dusted steps.
  const doorWidth = width * 0.18,
    doorHeight = wallHeight * 0.53,
    doorZ = halfDepth + radius + 0.18;
  mesh.box(
    [0, doorHeight / 2 + 0.4, doorZ],
    [doorWidth, doorHeight, 0.35],
    colour(0x533c2d),
  );
  for (let i = 0; i < 5; i++)
    mesh.box(
      [
        -doorWidth * 0.4 + i * doorWidth * 0.2,
        doorHeight / 2 + 0.4,
        doorZ + 0.21,
      ],
      [0.07, doorHeight - 0.2, 0.08],
      wood,
    );
  for (const side of [-1, 1])
    mesh.rod(
      [side * doorWidth * 0.56, 0.35, doorZ + 0.32],
      [side * doorWidth * 0.56, doorHeight + 0.55, doorZ + 0.32],
      0.15,
      carving,
      7,
    );
  const arch: Vec3[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI;
    arch.push([
      Math.cos(a) * doorWidth * 0.56,
      doorHeight + 0.5 + Math.sin(a) * 0.65,
      doorZ + 0.32,
    ]);
  }
  chain(mesh, arch, 0.16, carving, 6);
  mesh.ellipsoid(
    [doorWidth * 0.31, doorHeight * 0.53, doorZ + 0.47],
    [0.13, 0.13, 0.13],
    gold,
    7,
    4,
  );
  for (let i = 0; i < 3; i++) {
    mesh.box(
      [0, 0.3 + i * 0.3, doorZ + 2 - i * 0.55],
      [doorWidth + 1.2 - i * 0.15, 0.55, 1.3],
      colour(0x737e82),
    );
    mesh.ellipsoid(
      [0, 0.59 + i * 0.3, doorZ + 2 - i * 0.55],
      [(doorWidth + 1.2 - i * 0.15) / 2, 0.14, 0.65],
      snowLight,
      8,
      4,
    );
  }
  const chimneyX = -width * 0.25,
    chimneyZ = -depth * 0.18,
    chimneyY = roofHeight(chimneyX, chimneyZ);
  mesh.box(
    [chimneyX, chimneyY + 1.1, chimneyZ],
    [1.45, 4.4, 1.55],
    colour(0x766b61),
  );
  for (let y = chimneyY - 0.6; y < chimneyY + 3; y += 0.65)
    mesh.box(
      [chimneyX, y, chimneyZ + 0.8],
      [1.45, 0.06, 0.04],
      colour(0x484a46),
    );
  mesh.box([chimneyX, chimneyY + 3.34, chimneyZ], [1.95, 0.12, 1.95], colour(0x211d20));
  for (const side of [-1, 1]) {
    mesh.box([chimneyX + side * 0.98, chimneyY + 3.5, chimneyZ], [0.32, 0.4, 2.26], snowLight);
    mesh.box([chimneyX, chimneyY + 3.5, chimneyZ + side * 0.98], [1.64, 0.4, 0.32], snowLight);
  }
  // Evergreen garland, candle bulbs and separate tapered icicles along the eaves.
  for (const side of [-1, 1]) {
    const edge = side * (eave + 0.1);
    let last: Vec3 | undefined;
    for (let i = 0; i <= 12; i++) {
      const z = roofDepth * (i / 6 - 1);
      const y = wallHeight - 0.65 - Math.sin(i * Math.PI / 6) ** 2 * 0.88;
      const p: Vec3 = [edge, y, z];
      if (last) mesh.rod(last, p, 0.105, colour(0x294737), 4);
      if ((i + style) % 2 === 0) {
        mesh.ellipsoid(p, [0.17, 0.24, 0.17], (i + seed) % 3 ? glass : colour(0xffead1), 5, 3, 1.9);
      } else {
        const icicle = 0.65 + Math.sin(style + i * 3.2) ** 2 * 1.45;
        mesh.rod([edge, wallHeight + 0.5, z], [edge, wallHeight + 0.5 - icicle, z], 0.17, colour(0xb8cedf), 5, 0.012);
      }
      last = p;
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    mesh.ellipsoid([Math.cos(a) * 0.72, doorHeight * 0.75 + Math.sin(a) * 0.72, doorZ + 0.4],
      [0.27, 0.27, 0.17], i % 4 ? colour(0x244536) : redPaint, 4, 3);
  }
  if (facade===2) {
    // A sheltered upper gallery with a timber rail and a cap of fresh snow.
    const balconyY=wallHeight+.1, front=halfDepth+1.25;
    mesh.box([0,balconyY,front-.45],[width*.84,.45,1.72],wood);
    mesh.box([0,balconyY+.28,front-.45],[width*.85,.18,1.74],snow);
    for(let i=-6;i<=6;i++){
      const x=i*width*.065;
      mesh.box([x,balconyY+1.09,front+.38],[.16,1.85,.16],carving);
    }
    mesh.box([0,balconyY+2.01,front+.38],[width*.83,.26,.32],redPaint);
    mesh.box([0,balconyY+2.21,front+.38],[width*.84,.17,.4],snowLight);
    for(const side of [-1,1])mesh.rod([side*width*.38,wallHeight-2,halfDepth+.6],
      [side*width*.38,balconyY,front+.31],.19,wood,6);
  }
  if (style % 3 === 0) {
    // A projecting porch with carved posts differentiates farmhouses.
    for (const side of [-1, 1]) {
      const x = side * doorWidth * 0.85;
      mesh.rod([x, 0, doorZ + 2.8], [x, doorHeight + 1, doorZ + 2.8], 0.21, wood, 6);
    }
    mesh.box([0, doorHeight + 1, doorZ + 1.6], [doorWidth * 2, 0.38, 3.8], darkWood);
    mesh.box([0, doorHeight + 1.4, doorZ + 1.6], [doorWidth * 2.1, 0.5, 4], snowLight);
  }
  hangingLantern(mesh, doorWidth * 0.88, doorHeight * 0.86, doorZ + 1.0, 0.85);
  mesh.rod(
    [doorWidth * 0.88, doorHeight * 0.86 + 1.3, doorZ],
    [doorWidth * 0.88, doorHeight * 0.86 + 1.3, doorZ + 1],
    0.075,
    darkWood,
    6,
  );
  return mesh.build();
}

export function addLantern(
  mesh: MeshBuilder,
  x: number,
  y: number,
  z: number,
): void {
  log(mesh, [x, y, z], [x, y + 6.4, z], 0.18, darkWood);
  const crook: Vec3[] = [
    [x, y + 6.4, z],
    [x + 0.3, y + 6.8, z],
    [x + 0.9, y + 6.85, z],
    [x + 1.45, y + 6.55, z],
  ];
  chain(mesh, crook, 0.12, darkWood);
  hangingLantern(mesh, x + 1.45, y + 5.15, z, 1);
}

export function addBridge(mesh: MeshBuilder, z: number, ground: number): void {
  const half = 15,
    width = 6.4;
  const arch = (x: number) =>
    ground + 1.4 + 2.7 * Math.max(0, 1 - (x / half) ** 2);
  const deck = (x: number, depth: number): Vec3 => [x, arch(x), z + depth];
  for (let i = 0; i < 20; i++) {
    const x = -half + i * 1.5,
      nx = x + 1.5;
    const y = arch(x + 0.75);
    mesh.box([x + 0.75, y, z], [1.46, 0.65, width], wood);
    const normal: Vec3 = normalize([(x / (half * half)) * 5.4, 1, 0]);
    const nextNormal: Vec3 = normalize([(nx / (half * half)) * 5.4, 1, 0]);
    const a = deck(x, -width / 2 - 0.2),
      b = deck(nx, -width / 2 - 0.2),
      c = deck(nx, width / 2 + 0.2),
      d = deck(x, width / 2 + 0.2);
    for (const p of [a, b, c, d]) p[1] += 0.55;
    mesh.surface(a, d, c, [normal, normal, nextNormal], snow);
    mesh.surface(a, c, b, [normal, nextNormal, nextNormal], snow);
    if (i % 2 === 0)
      for (const side of [-1, 1]) {
        mesh.rod(
          [x, y + 0.2, z + side * 2.85],
          [x, y + 3.0, z + side * 2.85],
          0.17,
          darkWood,
          8,
        );
        mesh.ellipsoid(
          [x, y + 3.05, z + side * 2.85],
          [0.3, 0.16, 0.3],
          snowLight,
          8,
          4,
        );
      }
    for (const side of [-1, 1]) {
      mesh.rod(
        [x, arch(x) + 2.8, z + side * 2.85],
        [nx, arch(nx) + 2.8, z + side * 2.85],
        0.2,
        wood,
        8,
      );
      mesh.rod(
        [x, arch(x) + 3.02, z + side * 2.85],
        [nx, arch(nx) + 3.02, z + side * 2.85],
        0.15,
        snow,
        7,
      );
      mesh.rod(
        [x, arch(x) + 1.35, z + side * 2.85],
        [nx, arch(nx) + 1.35, z + side * 2.85],
        0.13,
        wood,
        6,
      );
    }
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 5; i++) {
      mesh.ellipsoid(
        [side * 13.8, ground + 0.3 + i * 0.43, z],
        [2.3 - i * 0.08, 0.55, width * 0.48],
        colour(i % 2 ? 0x87919a : 0x919ca4),
        8,
        4,
      );
    }
}

/** Local glass centers for the renderer's subtle amber light halos. */
export function cottageGlowPoints(
  width: number,
  depth: number,
  height: number,
): Vec3[] {
  const wallHeight = height * 0.51,
    rise = height - wallHeight;
  const courses = Math.max(7, Math.round(wallHeight / 1.12));
  const radius = (wallHeight / courses) * 0.52,
    doorWidth = width * 0.18,
    doorHeight = wallHeight * 0.53;
  const points: Vec3[] = [];
  for (const end of [-1, 1])
    for (const side of [-1, 1])
      points.push([
        side * width * 0.265,
        wallHeight * 0.6,
        end * (depth / 2 + radius + 0.3),
      ]);
  for (const side of [-1, 1])
    points.push([
      side * (width / 2 + radius + 0.35),
      wallHeight * 0.59,
      -depth * 0.15,
    ]);
  points.push([0, wallHeight + rise * 0.36, depth / 2 + 0.4]);
  points.push([doorWidth * 0.88, doorHeight * 0.86, depth / 2 + radius + 1.18]);
  return points;
}

export type LandmarkKind = "clock" | "mill" | "beacon" | "boathouse" | "church" | "market" | "spruce";

/** Small local meshes for the skyline silhouettes, each facing the incoming sleigh. */
export function addLandmark(mesh: MeshBuilder, kind: LandmarkKind, x: number, y: number, z: number, glows: number[]) {
  const fir = colour(0x174837), cream = colour(0xe6d4ae), slate = colour(0x324858);
  const bulb = (dx: number, dy: number, dz: number, radius = 0.4) => {
    mesh.ellipsoid([x + dx, y + dy, z + dz], [radius, radius, radius], glass, 6, 4, 2.2);
    glows.push(x + dx, y + dy, z + dz, 1.6);
  };
  if (kind === "spruce") {
    mesh.rod([x, y, z], [x, y + 29, z], 0.85, wood, 8, 0.15);
    for (let tier = 0; tier < 6; tier++) {
      const r = 9 - tier * 1.16, h = 6.6 + tier * 3.8;
      mesh.cone([x, y + h, z], r, 10, fir, 13, 0.4);
      mesh.cone([x, y + h + 1, z], r * 0.94, 9.8, snow, 13, 0.26);
      for (let i = 0; i < 13; i++) {
        const a = i * Math.PI * 2 / 13;
        bulb(Math.sin(a) * r * 0.99, h - 4.4, Math.cos(a) * r * 0.99, 0.24);
      }
    }
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      mesh.rod([x, y + 31, z], [x + Math.sin(a) * 2.1, y + 31 + Math.cos(a) * 2.1, z], 0.24, gold, 5, 0.02);
    }
    bulb(0, 31, 0, 0.8);
    return;
  }
  if (kind === "market") {
    for (let i = -1; i <= 1; i++) {
      const dx = i * 9.5;
      mesh.box([x + dx, y + 1.3, z], [8, 3, 5], wood);
      for (const side of [-1, 1])
        mesh.rod([x + dx + side * 3.5, y, z + 2], [x + dx + side * 3.5, y + 6, z + 2], 0.18, darkWood);
      for (let j = -4; j <= 4; j++)
        mesh.box([x + dx + j, y + 5.9, z], [1, 0.7, 7.5], j % 2 ? cream : i ? redPaint : fir);
      mesh.box([x + dx, y + 6.45, z], [9, 0.4, 7], snow);
      for (let j = -2; j <= 2; j++) {
        bulb(dx + j * 1.7, 5.3, 3.7, 0.17);
        mesh.box([x + dx + j * 1.25, y + 3.15, z + 1], [0.93, 0.82, 1], j % 2 ? redPaint : gold);
      }
    }
    return;
  }

  if (kind === "beacon") {
    for (let i = 0; i < 3; i++)
      mesh.cone([x, y + 4 + 8 * i, z], 5 - i, 8, i === 1 ? redPaint : cream, 10, 4 - i);
    mesh.cone([x, y + 24, z], 4.5, 1, slate, 10, 4.5);
    mesh.cone([x, y + 26, z], 2.9, 3.4, glass, 10, 2.9, 1.5);
    mesh.cone([x, y + 29, z], 4.4, 3.5, redPaint, 10, 0.25);
    bulb(0, 26.5, 3, 0.55);
    return;
  }

  if (kind === "mill" || kind === "boathouse") {
    const paint = kind === "mill" ? wood : redPaint;
    mesh.box([x, y + 5, z], [17, 11, 14], paint);
    for (const side of [-1, 1]) {
      mesh.quad([x, y + 18, z - 8], [x, y + 18, z + 8],
        [x + side * 10, y + 10.5, z + 8], [x + side * 10, y + 10.5, z - 8], snow);
      mesh.triangle([x - 8.5, y + 10.5, z + side * 7], [x + 8.5, y + 10.5, z + side * 7], [x, y + 18, z + side * 7], paint);
      mesh.box([x + side * 5, y + 6, z + 7.1], [2.5, 3.4, 0.23], glass, 1.35);
      bulb(side * 5, 6, 7.3);
    }
    if (kind === "mill") {
      const hub: Vec3 = [x, y + 12, z + 8.5];
      for (let i = 0; i < 4; i++) {
        const a = Math.PI * 0.2 + i * Math.PI / 2;
        const tip = (r: number, side: number): Vec3 => [x + Math.sin(a) * r + Math.cos(a) * side,
          y + 12 + Math.cos(a) * r - Math.sin(a) * side, z + 8.5];
        mesh.rod(hub, tip(12, 0), 0.24, darkWood, 6);
        mesh.quad(tip(3, 0), tip(12, 0), tip(12, 2.7), tip(3, 1.5), cream);
        for (let k = 4; k < 13; k += 2) mesh.rod(tip(k, 0), tip(k, 1 + k * 0.14), 0.09, wood, 4);
      }
    } else {
      for (let i = 0; i < 9; i++)
        mesh.box([x, y + 0.8, z + 7 + i], [5, 0.45, 0.9], wood);
      for (const dx of [-2, 2]) mesh.rod([x + dx, y - 2, z + 15], [x + dx, y + 2, z + 15], 0.4, darkWood);
    }
    return;
  }

  const church = kind === "church";
  const paint = church ? cream : redPaint;
  if (church) {
    mesh.box([x, y + 8, z - 3], [21, 17, 22], paint);
    for (const side of [-1, 1]) {
      mesh.quad([x, y + 29, z - 16], [x, y + 29, z + 10],
        [x + side * 12, y + 16, z + 10], [x + side * 12, y + 16, z - 16], snow);
      mesh.triangle([x - 10.5, y + 16, z + 8], [x + 10.5, y + 16, z + 8], [x, y + 29, z + 8], paint);
      for (let i = -2; i <= 1; i++) {
        mesh.box([x + side * 10.6, y + 9, z + i * 4.8], [0.35, 7, 2.5], glass, 1.5);
        bulb(side * 10.8, 10, i * 4.8);
      }
    }
  }
  const dz = church ? 9 : 0;
  const h = church ? 35 : 27;
  mesh.box([x, y + h / 2, z + dz], [10, h, 10], paint);
  for (const dx of [-4.9, 4.9])
    mesh.rod([x + dx, y, z + dz + 5], [x + dx, y + h, z + dz + 5], 0.35, wood);
  mesh.cone([x, y + h + 7, z + dz], 9, 16, slate, 8, 0.7);
  mesh.cone([x, y + h + 9, z + dz], 8, 15, snow, 8, 0.25);
  const center: Vec3 = [x, y + h - 6, z + dz + 5.15];
  mesh.ellipsoid(center, [3.7, 3.7, 0.24], gold, 16, 6, 1.15);
  for (const [dx, dy] of [[0, 2.9], [2.2, -0.9]])
    mesh.rod([x, center[1], center[2] + 0.3], [x + dx, center[1] + dy, center[2] + 0.3], 0.19, darkWood, 5);
  bulb(0, h + 17, dz, 0.8);
}
