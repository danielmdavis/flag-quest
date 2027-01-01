// Draws the Map view's outlines into map.json: the world with U.S. states as their own places, a closer map of every
// region named in places.json, and Greater Boston closer still. Rerun after adding a place in a new region.
// Needs the town outlines from census.gov (cb_2023_<state>_cousub_500k) and Natural Earth's provinces
// (ne_10m_admin_1_states_provinces), unzipped into data/map, with Malta from geoBoundaries (public domain): the others' is crude.
// Usage: node scripts/build-map.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { geoArea, geoAzimuthalEqualArea, geoBounds, geoCentroid, geoNaturalEarth1, geoPath } from "d3-geo";
import { geoProject } from "d3-geo-projection";
import { feature } from "topojson-client";
import { topology } from "topojson-server";
import { presimplify, simplify } from "topojson-simplify";
import * as shapefile from "shapefile";

const load = createRequire(import.meta.url);
const ROOT = path.join(import.meta.dirname, "..");
const DATA = path.join(ROOT, "data", "map");
const WIDTH = 1000;

// New England is divided into towns; elsewhere towns leave gaps, so those states use counties.
const TOWN_STATES = { Connecticut: "09", Maine: "23", Massachusetts: "25", "New Hampshire": "33", "Rhode Island": "44", Vermont: "50" };
const AREAS = {
  "Greater Boston": {
    region: "Massachusetts",
    parts: ["Arlington", "Belmont", "Boston", "Brookline", "Cambridge", "Chelsea", "Dedham", "Everett", "Malden", "Medford",
      "Milton", "Needham", "Newton", "Quincy", "Revere", "Somerville", "Waltham", "Watertown", "Winthrop"],
  },
};

const collection = (features) => ({ type: "FeatureCollection", features });
// Spherical shapes wound the wrong way cover the whole globe except themselves.
function rewind(f) {
  const polygons = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  const coordinates = polygons.map((rings) => rings.map((ring, i) => {
    const inside = geoArea({ type: "Polygon", coordinates: [ring] }) < 2 * Math.PI;
    return inside === (i === 0) ? ring : [...ring].reverse();
  }));
  return { ...f, geometry: { type: "MultiPolygon", coordinates } };
}
const named = (features, name) => features.filter((f) => f.geometry).map((f) => ({ ...rewind(f), properties: { name: name(f) } }));
const read = (file) => shapefile.read(path.join(DATA, `${file}.shp`), path.join(DATA, `${file}.dbf`), { encoding: "utf-8" });

const world = load("world-atlas/countries-50m.json"), us = load("us-atlas/counties-10m.json");
const countries = named(feature(world, world.objects.countries).features, (f) => f.properties.name)
  .filter((f) => !["Antarctica", "United States of America"].includes(f.properties.name));
const stateShapes = feature(us, us.objects.states).features.filter((f) => Number(f.id) <= 56);
const states = named(stateShapes, (f) => f.properties.name);
const unpad = (s) => s.replace(/\0+$/, "");   // Natural Earth pads its names
const provinces = (await read("ne_10m_admin_1_states_provinces")).features
  .map((f) => ({ ...f, properties: { admin: unpad(f.properties.admin), name: unpad(f.properties.name || "") } }));
const fine = load("world-atlas/countries-10m.json");

async function partsOf(region, divided) {
  const code = TOWN_STATES[region];
  if (code) {
    const { features } = await read(`cb_2023_${code}_cousub_500k`);
    return named(features.filter((f) => f.properties.COUSUBFP !== "00000"), (f) => f.properties.NAME.replace(/ Town$/, ""));
  }
  const state = stateShapes.find((f) => f.properties.name === region);
  if (state) return named(feature(us, us.objects.counties).features.filter((f) => String(f.id).startsWith(state.id)), (f) => f.properties.name);
  if (region === "Malta") {
    return named(JSON.parse(fs.readFileSync(path.join(DATA, "geoBoundaries-MLT-ADM0.geojson"), "utf8")).features, () => region);
  }
  if (divided) return named(provinces.filter((f) => f.properties.admin === region), (f) => f.properties.name);
  return named(feature(fine, fine.objects.countries).features.filter((f) => f.properties.name === region), (f) => f.properties.name);
}

const flat = geoPath();
// A shape's biggest piece.
function mainland({ type, coordinates }) {
  const pieces = (type === "Polygon" ? [coordinates] : coordinates).map((c) => ({ type: "Polygon", coordinates: c }));
  return pieces.reduce((a, b) => (flat.area(b) > flat.area(a) ? b : a));
}

// Where a shape's label goes: the spot with the most room around it. Labels are wide, so room to the sides counts less.
function roomiest(f) {
  const piece = mainland(f.geometry), [[x0, y0], [x1, y1]] = flat.bounds(piece), WIDE = 3, N = 40;
  const edges = piece.coordinates.flatMap((ring) => ring.slice(1).map((b, i) => [ring[i], b]));
  let best = { room: 0, at: flat.centroid(piece) };
  for (let i = 1; i < N; i++) {
    for (let j = 1; j < N; j++) {
      const x = x0 + ((x1 - x0) * i) / N, y = y0 + ((y1 - y0) * j) / N;
      let inside = false, room = Infinity;
      for (const [[ax, ay], [bx, by]] of edges) {
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
        const ux = (bx - ax) / WIDE, uy = by - ay, px = (x - ax) / WIDE, py = y - ay;
        const t = Math.max(0, Math.min(1, (px * ux + py * uy) / (ux * ux + uy * uy || 1)));
        room = Math.min(room, Math.hypot(px - t * ux, py - t * uy));
      }
      if (inside && room > best.room) best = { room, at: [x, y] };
    }
  }
  return { at: best.at.map((v) => Math.round(v * 10) / 10), room: Math.round(best.room * 10) / 10 };
}

// Flattens the shapes onto a map, drops detail too small to see without opening gaps between neighbors, and writes SVG paths.
function draw(features, projection, frame, detail) {
  projection.fitWidth(WIDTH, frame);
  const h = Math.ceil(geoPath(projection).bounds(frame)[1][1]);
  const level = geoProject(collection(features), projection);
  const topo = simplify(presimplify(topology({ shapes: level })), detail);
  const line = geoPath().digits(1);
  const shapes = feature(topo, topo.objects.shapes).features.map((f, i) => ({
    name: f.properties.name, d: line(f) || "", ...roomiest(level.features[i]),
  }));
  return { w: WIDTH, h, shapes };
}

function centered(frame) {
  const [lon, lat] = geoCentroid(frame);
  return geoAzimuthalEqualArea().rotate([-lon, -lat]);
}

const places = Object.values(load("../places.json"));
const everywhere = [...countries, ...states];
const map = { world: draw(everywhere, geoNaturalEarth1(), collection(everywhere), 0.15), regions: {}, areas: {} };
for (const region of [...new Set(places.map((p) => p.region))].sort()) {
  const parts = await partsOf(region, places.some((p) => p.region === region && p.part));
  if (!parts.length) throw new Error(`No outlines for ${region}`);
  const outlines = Object.fromEntries(Object.entries(AREAS).filter(([, a]) => a.region === region).map(([n, a]) => [n, a.parts]));
  map.regions[region] = draw(parts, centered(collection(parts)), collection(parts), 0.5);
  for (const [name, members] of Object.entries(outlines)) {
    const core = collection(parts.filter((f) => members.includes(f.properties.name)));
    const [[west, south], [east, north]] = geoBounds(core);
    // Neighbors fill the space beside the area on a wide screen.
    const wide = (east - west) * 1.3, tall = (north - south) * 0.6;
    const near = parts.filter((f) => {
      const [[w, s], [e, n]] = geoBounds(f);
      return e > west - wide && w < east + wide && n > south - tall && s < north + tall;
    });
    map.areas[name] = { region, parts: members, ...draw(near, centered(core), core, 0.5) };
  }
}
const file = path.join(ROOT, "map.json");
fs.writeFileSync(file, JSON.stringify(map));
console.log(`${map.world.shapes.length} places, ${Object.keys(map.regions).length} closer maps, ${Math.round(fs.statSync(file).size / 1024)} KB`);
