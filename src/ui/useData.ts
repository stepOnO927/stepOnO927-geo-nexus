import { useEffect, useState } from "react";
import { loadMeta, loadWorld, loadLand, type Meta, type WorldFeature } from "../core/data";
import type { MultiPolygon } from "../core/geo";

export function useMeta() {
  const [m, setM] = useState<Meta | null>(null);
  useEffect(() => { loadMeta().then(setM); }, []);
  return m;
}
export function useWorld() {
  const [d, setD] = useState<{ meta: Meta; world: WorldFeature[] } | null>(null);
  useEffect(() => { Promise.all([loadMeta(), loadWorld()]).then(([meta, world]) => setD({ meta, world })); }, []);
  return d;
}
export function useLand() {
  const [d, setD] = useState<{ meta: Meta; land: MultiPolygon } | null>(null);
  useEffect(() => { Promise.all([loadMeta(), loadLand()]).then(([meta, land]) => setD({ meta, land })); }, []);
  return d;
}
