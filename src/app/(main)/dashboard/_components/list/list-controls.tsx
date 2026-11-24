"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

/** Sets one URL search parameter and goes back to page 1. An empty value removes it. */
function useSetParam() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();

  return (name: string, value: string) => {
    const params = new URLSearchParams(searchParams);
    if (value) params.set(name, value);
    else params.delete(name);
    params.delete("page");
    startTransition(() => router.replace(`${pathname}?${params.toString()}`, { scroll: false }));
  };
}

/** Search box bound to the `q` URL parameter. The list is filtered on the server. */
export function ListSearch({ placeholder }: { placeholder: string }) {
  const searchParams = useSearchParams();
  const setParam = useSetParam();
  const [value, setValue] = useState(searchParams.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <InputGroup className="h-8 w-full md:w-72">
      <InputGroupAddon align="inline-start">
        <Search className="size-3.5" />
      </InputGroupAddon>
      <InputGroupInput
        className="h-8"
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(event) => {
          const next = event.target.value;
          setValue(next);
          // Wait for a pause in typing before asking the server.
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setParam("q", next.trim()), 300);
        }}
      />
    </InputGroup>
  );
}

/** Dropdown bound to a URL parameter. The first option should have an empty value ("All"). */
export function ListFilter({
  name,
  label,
  options,
}: {
  name: string;
  label: string;
  options: ReadonlyArray<{ value: string; label: string }>;
}) {
  const searchParams = useSearchParams();
  const setParam = useSetParam();

  return (
    <NativeSelect
      size="sm"
      aria-label={label}
      value={searchParams.get(name) ?? ""}
      onChange={(event) => setParam(name, event.target.value)}
    >
      {options.map((option) => (
        <NativeSelectOption key={option.value} value={option.value}>
          {option.label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

/** Date input bound to a URL parameter (`YYYY-MM-DD`). `fallback` is the day in effect when the URL has none. */
export function ListDateFilter({ name, label, fallback = "" }: { name: string; label: string; fallback?: string }) {
  const searchParams = useSearchParams();
  const setParam = useSetParam();

  return (
    <label htmlFor={`filter-${name}`} className="text-muted-foreground flex items-center gap-2 text-sm">
      {label}
      <Input
        id={`filter-${name}`}
        className="h-8 w-40"
        type="date"
        value={searchParams.get(name) ?? fallback}
        onChange={(event) => setParam(name, event.target.value)}
      />
    </label>
  );
}
