"use client";

import { useParams, useRouter } from "next/navigation";
import { type FormEvent, useRef, useState } from "react";
import { api, post } from "../../../account-api";
import { useWorkspace } from "../../../workspace";

export default function SettingsPage() {
  const { id } = useParams<{ id: string }>();
  const { enterprises, reload } = useWorkspace();
  const router = useRouter();
  const active = enterprises.find((item) => item.id === id);
  const confirmation = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  if (!active) return null;

  async function action(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Unable to save changes",
      );
    } finally {
      setBusy(false);
    }
  }

  function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get("name");
    void action(async () => {
      await api(`/enterprises/${id}`, { ...post({ name }), method: "PATCH" });
      await reload();
      setNotice("Enterprise details saved.");
    });
  }

  return (
    <>
      <section className="panel management-panel">
        <h2>Enterprise details</h2>
        <form onSubmit={rename}>
          <label>
            Enterprise name
            <input
              name="name"
              defaultValue={active.name}
              key={active.name}
              maxLength={100}
              required
              readOnly={active.role !== "owner"}
            />
          </label>
          {active.role === "owner" && (
            <button type="submit" disabled={busy}>
              Save changes
            </button>
          )}
        </form>
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
      </section>
      {active.role === "owner" && (
        <section className="panel danger-panel">
          <h2>Delete enterprise</h2>
          <p>
            Deleting this enterprise will remove its datasets and member access
            from the workspace.
          </p>
          <button
            type="button"
            className="danger"
            disabled={busy}
            onClick={() => confirmation.current?.showModal()}
          >
            Delete enterprise
          </button>
          <dialog ref={confirmation} aria-labelledby="delete-title">
            <h2 id="delete-title">Delete {active.name}?</h2>
            <p>
              Members will lose access, and the enterprise and its datasets will
              disappear from the workspace. The records will be retained in the
              database.
            </p>
            <div className="dialog-actions">
              <button
                type="button"
                className="secondary"
                onClick={() => confirmation.current?.close()}
              >
                Cancel
              </button>
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={() => {
                  confirmation.current?.close();
                  void action(async () => {
                    await api(`/enterprises/${id}`, { method: "DELETE" });
                    await reload();
                    router.replace("/");
                  });
                }}
              >
                Confirm deletion
              </button>
            </div>
          </dialog>
        </section>
      )}
    </>
  );
}
