"use client";

import { useParams } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { api, post } from "../../../account-api";
import { type Member, useWorkspace } from "../../../workspace";

export default function MembersPage() {
  const { id } = useParams<{ id: string }>();
  const { enterprises } = useWorkspace();
  const role = enterprises.find((item) => item.id === id)?.role;
  const path = `/enterprises/${id}/members`;
  const [members, setMembers] = useState<Member[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    setBusy(true);
    setError("");
    setMembers([]);
    void api<Member[]>(path, { signal: abort.signal })
      .then(setMembers)
      .catch((failure: unknown) => {
        if (!abort.signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : "Unable to load members",
          );
      })
      .finally(() => {
        if (!abort.signal.aborted) setBusy(false);
      });
    return () => abort.abort();
  }, [path]);

  async function change(work: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await work();
      setMembers(await api<Member[]>(path));
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Unable to update members",
      );
    } finally {
      setBusy(false);
    }
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void change(async () => {
      await api(
        path,
        post({ email: data.get("email"), role: data.get("role") ?? "member" }),
      );
      form.reset();
    });
  }

  return (
    <section className="panel">
      <h2>Members</h2>
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">Updating member list…</p>}
      <div className="table-scroll">
        <table className="members-table">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Email</th>
              <th scope="col">Role</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {members.map((member) => {
              const canRemove =
                (role === "owner" && member.role !== "owner") ||
                (role === "admin" && member.role === "member");
              return (
                <tr key={member.id}>
                  <th scope="row">{member.name}</th>
                  <td>{member.email}</td>
                  <td>
                    {role === "owner" && member.role !== "owner" ? (
                      <select
                        aria-label={`Role for ${member.name}`}
                        disabled={busy}
                        value={member.role}
                        onChange={(event) => {
                          const nextRole = event.target.value;
                          void change(() =>
                            api(`${path}/${member.id}`, {
                              ...post({ role: nextRole }),
                              method: "PATCH",
                            }),
                          );
                        }}
                      >
                        <option value="member">Member</option>
                        <option value="admin">Admin</option>
                      </select>
                    ) : (
                      <span className="role-label">{member.role}</span>
                    )}
                  </td>
                  <td>
                    {canRemove && (
                      <button
                        type="button"
                        className="secondary"
                        aria-label={`Remove ${member.name}`}
                        disabled={busy}
                        onClick={() => {
                          void change(() =>
                            api(`${path}/${member.id}`, { method: "DELETE" }),
                          );
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {(role === "owner" || role === "admin") && (
        <div className="add-member">
          <h3>Add a member</h3>
          <form onSubmit={add}>
            <label>
              Registered email
              <input name="email" type="email" maxLength={254} required />
            </label>
            {role === "owner" && (
              <label>
                Role
                <select name="role">
                  <option value="member">Member</option>
                  <option value="admin">Admin</option>
                </select>
              </label>
            )}
            <button type="submit" disabled={busy}>
              Add member
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
