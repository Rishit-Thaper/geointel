"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { api, post } from "./account-api";
import { ApiStatus } from "./status";
import { useWorkspace } from "./workspace";

export default function HomePage() {
  const router = useRouter();
  const {
    account,
    enterprises,
    pending,
    error: loadError,
    reload,
    create,
    logout,
  } = useWorkspace();
  const [signup, setSignup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!account || !enterprises.length) return;
    const previous = localStorage.getItem(`geointel:enterprise:${account.id}`);
    const enterprise =
      enterprises.find((item) => item.id === previous) ?? enterprises[0];
    router.replace(`/enterprises/${enterprise.id}/datasets`);
  }, [account, enterprises, router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      if (account) {
        const enterprise = await create(String(data.get("name")));
        localStorage.setItem(
          `geointel:enterprise:${account.id}`,
          enterprise.id,
        );
        router.replace(`/enterprises/${enterprise.id}/datasets`);
        return;
      }
      const email = data.get("email");
      const password = data.get("password");
      if (signup) {
        await api(
          "/auth/signup",
          post({ name: data.get("name"), email, password }),
          false,
        );
        setSignup(false);
      }
      await api("/auth/login", post({ email, password }), false);
      await reload();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Request failed. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="entry">
      <div className="brand">
        <span className="brand-mark">G</span>GeoIntel
      </div>
      {pending || (account && enterprises.length) ? (
        <p role="status">Opening workspace…</p>
      ) : loadError ? (
        <div className="panel">
          <p role="alert">{loadError}</p>
          <button
            type="button"
            onClick={() => void reload().catch(() => undefined)}
          >
            Retry
          </button>
        </div>
      ) : (
        <section className="panel">
          <h1>
            {account
              ? "Set up your workspace"
              : signup
                ? "Create an account"
                : "Sign in"}
          </h1>
          {error && <p role="alert">{error}</p>}
          {account && (
            <p>
              Create an enterprise for your own work, or ask an owner or admin
              to add <strong>{account.email}</strong> to an existing one.
            </p>
          )}
          <form onSubmit={submit} key={account ? "enterprise" : String(signup)}>
            {(account || signup) && (
              <label>
                {account ? "Enterprise name" : "Name"}
                <input name="name" required maxLength={100} />
              </label>
            )}
            {!account && (
              <>
                <label>
                  Email
                  <input
                    name="email"
                    type="email"
                    required
                    maxLength={254}
                    autoComplete="email"
                  />
                </label>
                <label>
                  Password
                  <input
                    name="password"
                    type="password"
                    required
                    minLength={signup ? 15 : undefined}
                    maxLength={128}
                    autoComplete={signup ? "new-password" : "current-password"}
                  />
                </label>
                {signup && <small>Use at least 15 characters.</small>}
              </>
            )}
            <button type="submit" disabled={busy}>
              {busy
                ? "Working…"
                : account
                  ? "Create enterprise"
                  : signup
                    ? "Create account"
                    : "Sign in"}
            </button>
          </form>
          {account && (
            <>
              <div className="account-bar">
                <button
                  className="secondary"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setBusy(true);
                    setNotice("");
                    void reload()
                      .then((list) => {
                        if (!list.length)
                          setNotice(
                            "No enterprise access yet. Ask the owner or admin to add your email, then check again.",
                          );
                      })
                      .catch(() => undefined)
                      .finally(() => setBusy(false));
                  }}
                >
                  Check for access
                </button>
                <button
                  className="secondary"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setBusy(true);
                    setNotice("");
                    setError("");
                    void logout()
                      .catch((failure: unknown) =>
                        setError(
                          failure instanceof Error
                            ? failure.message
                            : "Unable to sign out",
                        ),
                      )
                      .finally(() => setBusy(false));
                  }}
                >
                  Sign out
                </button>
              </div>
              {notice && <p role="status">{notice}</p>}
            </>
          )}
          {!account && (
            <button
              className="secondary"
              disabled={busy}
              type="button"
              onClick={() => {
                setSignup(!signup);
                setError("");
              }}
            >
              {signup ? "Back to sign in" : "Create an account"}
            </button>
          )}
        </section>
      )}
      <ApiStatus />
    </main>
  );
}
