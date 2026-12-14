"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { useWorkspace } from "../../workspace";

export default function EnterpriseLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const path = usePathname();
  const { account, enterprises, pending, error, logout, deferLeave } =
    useWorkspace();
  const [logoutError, setLogoutError] = useState("");
  const active = enterprises.find((enterprise) => enterprise.id === id);
  const base = `/enterprises/${id}`;
  const inManagement =
    path === `${base}/settings` || path === `${base}/members`;

  function guardLink(href: string) {
    return (event: { preventDefault: () => void }) => {
      if (path !== href && deferLeave(() => router.push(href)))
        event.preventDefault();
    };
  }

  useEffect(() => {
    if (pending || error) return;
    if (!account || !active) {
      router.replace("/");
      return;
    }
    localStorage.setItem(`geointel:enterprise:${account.id}`, active.id);
  }, [account, active, pending, error, router]);

  if (error)
    return (
      <main className="entry">
        <p role="alert">{error}</p>
        <Link href="/">Return to GeoIntel</Link>
      </main>
    );
  if (!account || pending || !active)
    return (
      <main className="entry">
        <p role="status">Opening workspace…</p>
      </main>
    );

  return (
    <div className="dashboard">
      <aside className="dashboard-sidebar">
        <Link
          className="brand"
          href={`${base}/datasets`}
          onNavigate={guardLink(`${base}/datasets`)}
        >
          <span className="brand-mark">G</span>GeoIntel
        </Link>
        <nav aria-label="Workspace">
          <Link
            href={`${base}/datasets`}
            onNavigate={guardLink(`${base}/datasets`)}
            aria-current={path === `${base}/datasets` ? "page" : undefined}
          >
            <span className="nav-icon" aria-hidden="true">
              ▤
            </span>
            Datasets
          </Link>
          <Link
            href={`${base}/analysis`}
            onNavigate={guardLink(`${base}/analysis`)}
            aria-current={path === `${base}/analysis` ? "page" : undefined}
          >
            <span className="nav-icon" aria-hidden="true">
              ⌖
            </span>
            Spatial analysis
          </Link>
          <Link
            href={`${base}/scenarios`}
            onNavigate={guardLink(`${base}/scenarios`)}
            aria-current={path === `${base}/scenarios` ? "page" : undefined}
          >
            <span className="nav-icon" aria-hidden="true">
              ◇
            </span>
            Scenarios
          </Link>
          <Link
            href={`${base}/coordinates`}
            onNavigate={guardLink(`${base}/coordinates`)}
            aria-current={path === `${base}/coordinates` ? "page" : undefined}
          >
            <span className="nav-icon" aria-hidden="true">
              ⊕
            </span>
            Coordinate Builder
          </Link>
          <Link
            href={`${base}/settings`}
            onNavigate={guardLink(`${base}/settings`)}
            aria-current={inManagement ? "page" : undefined}
          >
            <span className="nav-icon" aria-hidden="true">
              ⚙
            </span>
            Enterprise management
          </Link>
        </nav>
      </aside>
      <div className="dashboard-body">
        <header className="dashboard-topbar">
          {enterprises.length > 1 ? (
            <select
              aria-label="Switch enterprise"
              value={id}
              onChange={(event) => {
                const href = `/enterprises/${event.target.value}/datasets`;
                const leave = () => router.push(href);
                if (!deferLeave(leave)) leave();
              }}
            >
              {enterprises.map((enterprise) => (
                <option key={enterprise.id} value={enterprise.id}>
                  {enterprise.name}
                </option>
              ))}
            </select>
          ) : (
            <strong>{active.name}</strong>
          )}
          <div className="dashboard-account">
            <span>
              {account.name}
              <small>{active.role}</small>
            </span>
            <button
              className="secondary"
              type="button"
              onClick={() => {
                const leave = () => {
                  void logout()
                    .then(() => router.replace("/"))
                    .catch((failure: unknown) => {
                      setLogoutError(
                        failure instanceof Error
                          ? failure.message
                          : "Unable to sign out",
                      );
                    });
                };
                if (!deferLeave(leave)) leave();
              }}
            >
              Sign out
            </button>
          </div>
        </header>
        <main className="dashboard-content">
          {logoutError && <p role="alert">{logoutError}</p>}
          {inManagement && (
            <>
              <div className="page-heading">
                <h1>Enterprise management</h1>
                <p>Update enterprise details and control workspace access.</p>
              </div>
              <nav
                aria-label="Enterprise management"
                className="management-tabs"
              >
                <Link
                  href={`${base}/settings`}
                  aria-current={path.endsWith("/settings") ? "page" : undefined}
                >
                  Settings
                </Link>
                <Link
                  href={`${base}/members`}
                  aria-current={path.endsWith("/members") ? "page" : undefined}
                >
                  Members
                </Link>
              </nav>
            </>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
