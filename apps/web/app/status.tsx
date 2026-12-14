"use client";

import { useEffect, useState } from "react";

type ApiHealth = {
  status: "ok";
  database: "connected";
  postgis: "available";
};

export function ApiStatus() {
  const [message, setMessage] = useState("Checking API and database…");

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/health", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("API or database unavailable");
        return (await response.json()) as ApiHealth;
      })
      .then((health) =>
        setMessage(
          `API ready · Database ${health.database} · PostGIS ${health.postgis}`,
        ),
      )
      .catch((error: unknown) => {
        if (error instanceof Error && error.name !== "AbortError") {
          setMessage("API or database unavailable. Check the setup guide.");
        }
      });

    return () => controller.abort();
  }, []);

  return (
    <div className="status" role="status">
      {message}
    </div>
  );
}
