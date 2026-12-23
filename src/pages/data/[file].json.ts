import type { APIRoute, GetStaticPaths } from "astro";
import { DATA_FILES, dataIndex } from "@/lib/open-data";

export const getStaticPaths = (() =>
  ["index", ...Object.keys(DATA_FILES)].map((file) => ({
    params: { file },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ params }) => {
  const name = params.file as string;
  if (name === "index") return Response.json(dataIndex());
  const { load, ...about } = DATA_FILES[name];
  return Response.json({ ...about, items: await load() });
};
