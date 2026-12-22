import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle, MapPin, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { searchCities, loadCity } from "@/lib/city.functions";
import type { CityLocation } from "@/data/city";
import { useCity } from "./city-store";
export function CitySearch() {
  const { dataset, city, setDataset } = useCity();
  const activeCity = dataset?.city ?? city;
  const search = useServerFn(searchCities);
  const load = useServerFn(loadCity);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CityLocation[]>([]);
  const [busy, setBusy] = useState<"search" | "load" | null>(null);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const [radius, setRadius] = useState("600");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [expanded, setExpanded] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy("search");
    setError("");
    setSearched(false);
    try {
      setResults(await search({ data: { query } }));
      setSearched(true);
    } catch {
      setError("City search is unavailable. Please try again.");
    } finally {
      setBusy(null);
    }
  }
  async function select(city: CityLocation, custom = false) {
    setBusy("load");
    setError("");
    try {
      const data = await load({
        data: {
          city,
          latitude: custom ? Number(latitude) : city.latitude,
          longitude: custom ? Number(longitude) : city.longitude,
          radius: Number(radius),
        },
      });
      setDataset(data);
      setExpanded(false);
      setLatitude(String(data.center.lat));
      setLongitude(String(data.center.lon));
      setResults([]);
      setSearched(false);
      if (!data.features.length)
        setError("No mapped geometry was returned. Try a smaller area or another location.");
    } catch {
      setError("City data couldn’t be loaded. Try a smaller area.");
    } finally {
      setBusy(null);
    }
  }
  return (
    <section className="grid-city-search">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="text-sm flex items-center gap-2">
          <MapPin size={16} className="text-primary" />
          {activeCity
            ? `${activeCity.name}, ${activeCity.region || activeCity.country}`
            : "Find a city"}
        </h2>
        {(dataset || city) && (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setExpanded((value) => !value)}
              disabled={busy !== null}
            >
              {expanded ? "Cancel" : "Change city"}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title="Clear city"
              aria-label="Clear city"
              disabled={busy !== null}
              onClick={() => {
                setDataset(null);
                setError("");
                setExpanded(false);
                setResults([]);
                setSearched(false);
              }}
            >
              <X />
            </Button>
          </div>
        )}
      </div>
      {(!dataset || expanded) && (
        <form onSubmit={submit} className="flex flex-wrap items-center gap-3">
          <input
            aria-label="Search city"
            placeholder="City name, e.g. Flower Mound"
            value={query}
            minLength={2}
            maxLength={100}
            required
            onChange={(e) => setQuery(e.target.value)}
            className="min-w-0 flex-1 w-40 basis-full sm:basis-auto"
          />
          <Select value={radius} onValueChange={setRadius}>
            <SelectTrigger aria-label="Mapped area" className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="dark grid-theme">
              <SelectItem value="350">700 m area</SelectItem>
              <SelectItem value="600">1.2 km area</SelectItem>
              <SelectItem value="800">1.6 km area</SelectItem>
            </SelectContent>
          </Select>
          <Button type="submit" disabled={busy !== null}>
            {busy === "search" ? <LoaderCircle className="animate-spin" /> : <Search />}Search
          </Button>
        </form>
      )}
      {city && !dataset && (
        <p className="text-xs text-muted-foreground mt-3" role="status">
          Saved city context restored. Reload mapped data to view the map again.
        </p>
      )}
      {busy === "load" && (
        <p role="status" className="text-xs text-muted-foreground mt-4 flex gap-2 items-center">
          <LoaderCircle className="animate-spin" size={14} />
          Loading mapped streets, buildings, power infrastructure and weather…
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-warning mt-4">
          {error}
        </p>
      )}
      {searched && !results.length && (
        <p className="text-xs text-muted-foreground mt-4">
          No cities found. Try a different spelling.
        </p>
      )}
      {results.length > 0 && (
        <div className="grid gap-2 mt-4 sm:grid-cols-2">
          {results.map((city) => (
            <Button
              key={city.id}
              variant="outline"
              className="h-auto min-h-14 text-left justify-start whitespace-normal"
              disabled={busy !== null}
              onClick={() => select(city)}
            >
              <MapPin size={15} />
              <span className="min-w-0">
                <strong className="text-xs font-medium">{city.name}</strong>
                <span className="block text-[10px] text-muted-foreground mt-1">
                  {[city.region, city.country].filter(Boolean).join(", ")}
                </span>
              </span>
            </Button>
          ))}
        </div>
      )}
      {dataset && !expanded && (
        <details className="mt-4">
          <summary className="cursor-pointer text-xs text-muted-foreground">
            Neighborhood location
          </summary>
          <form
            className="flex gap-3 flex-wrap mt-4"
            onSubmit={(e) => {
              e.preventDefault();
              void select(dataset.city, true);
            }}
          >
            <label className="text-[10px] text-muted-foreground">
              Latitude
              <input
                aria-label="Neighborhood latitude"
                type="number"
                min="-85"
                max="85"
                step="any"
                required
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="block mt-1 w-36"
              />
            </label>
            <label className="text-[10px] text-muted-foreground">
              Longitude
              <input
                aria-label="Neighborhood longitude"
                type="number"
                min="-180"
                max="180"
                step="any"
                required
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="block mt-1 w-36"
              />
            </label>
            <Button className="self-end" disabled={busy !== null}>
              Load neighborhood
            </Button>
          </form>
        </details>
      )}
    </section>
  );
}
