import type { CityDataset, CityLocation } from "./city";
import { mappedOperators } from "./power-network";

export type CityProviderOption = {
  name: string;
  provenance: "city-directory" | "mapped";
  role: string;
  url: string;
};

// Service territories vary by address. These are researched city-level choices,
// not address assignments, grid coordinates, or a live utility connection.
export function researchedProviders(city: CityLocation): CityProviderOption[] {
  const name = city.name.toLowerCase().replace(/[^a-z]/g, "");
  if (
    name !== "flowermound" ||
    !["US", "United States"].includes(city.country) ||
    city.region !== "Texas" ||
    Math.abs(city.latitude - 33.015) > 0.15 ||
    Math.abs(city.longitude + 97.097) > 0.15
  )
    return [];
  return [
    {
      name: "Oncor",
      provenance: "city-directory",
      role: "Electricity delivery utility · retail plan chosen separately",
      url: "https://www.oncor.com/",
    },
    {
      name: "CoServ Electric",
      provenance: "city-directory",
      role: "Electric cooperative · serves parts of Flower Mound",
      url: "https://www.coserv.com/",
    },
  ];
}

export const flowerMoundProviderSource =
  "https://onepublicgrid.com/setup-utilities/texas/flower-mound";

export function cityProviderOptions(data: CityDataset): CityProviderOption[] {
  const researched = researchedProviders(data.city);
  const canonical = (name: string) =>
    name
      .toLowerCase()
      .replace(/[^a-z]/g, "")
      .replace(/electric$/, "");
  return [
    ...researched,
    ...mappedOperators(data.features)
      .filter(
        (name) => !researched.some((provider) => canonical(provider.name) === canonical(name)),
      )
      .map((name): CityProviderOption => ({
        name,
        provenance: "mapped",
        role: "Mapped electrical operator / owner",
        url: "https://www.openstreetmap.org/",
      })),
  ];
}
