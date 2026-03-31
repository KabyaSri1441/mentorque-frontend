import { useState, useEffect, useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import { getMyAvailability, addAvailability, deleteAvailability } from "../api/availability";
import { updateMyDescription } from "../api/users";

const TIMEZONE_OPTIONS = [
  { value: "UTC", label: "GMT (GMT+0)" },
  { value: "IST", label: "IST (GMT+5:30)" },
];

const ROLE_HEADINGS = {
  USER: "User Dashboard",
  MENTOR: "Mentor Dashboard",
};

function formatDisplay(isoString, tz) {
  try {
    return new Date(isoString).toLocaleString("en-IN", {
      timeZone: tz === "IST" ? "Asia/Kolkata" : "UTC",
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return isoString;
  }
}

export default function AvailabilityDashboard({ role = "USER" }) {
  const { user } = useAuth();
  const [displayTimezone, setDisplayTimezone] = useState("IST");
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Description state
  const [description, setDescription] = useState("");
  const [editingDesc, setEditingDesc] = useState(false);
  const [savingDesc, setSavingDesc] = useState(false);

  // Form state
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");

  // Sync description when user loads
  useEffect(() => {
    if (user?.description !== undefined) {
      setDescription(user.description || "");
    }
  }, [user]);

  const fetchSlots = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const data = await getMyAvailability();
      const mine = data.filter(
        (s) => s.userId === user.id || s.mentorId === user.id
      );
      setSlots(mine);
    } catch (e) {
      setError(e.message || "Failed to load availability");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchSlots();
  }, [fetchSlots]);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!date || !startTime || !endTime) {
      setError("Please fill in all fields");
      return;
    }
    if (startTime >= endTime) {
      setError("End time must be after start time");
      return;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const tzOffset = displayTimezone === "IST" ? "+05:30" : "+00:00";
      await addAvailability({
        date: date,
        startTime: `${date}T${startTime}:00${tzOffset}`,
        endTime: `${date}T${endTime}:00${tzOffset}`,
        timezone: displayTimezone,
      });
      setSuccess("Availability added!");
      setDate("");
      setStartTime("09:00");
      setEndTime("10:00");
      await fetchSlots();
      setTimeout(() => setSuccess(""), 3000);
    } catch (e) {
      setError(e.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    setError("");
    try {
      await deleteAvailability(id);
      setSlots((prev) => prev.filter((s) => s.id !== id));
    } catch (e) {
      setError(e.message || "Failed to delete");
    }
  };

  const handleSaveDescription = async () => {
    setSavingDesc(true);
    setError("");
    try {
      await updateMyDescription(user.id, description);
      setEditingDesc(false);
      setSuccess("Description updated!");
      setTimeout(() => setSuccess(""), 3000);
    } catch (e) {
      setError(e.message || "Failed to update description");
    } finally {
      setSavingDesc(false);
    }
  };

  const heading = ROLE_HEADINGS[role] ?? ROLE_HEADINGS.USER;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold text-white">{heading}</h1>
        <p className="text-slate-400">Manage your availability.</p>
      </header>

      {error && (
        <div className="text-red-400 text-sm bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-2">
          {error}
        </div>
      )}
      {success && (
        <div className="text-green-400 text-sm bg-green-500/10 border border-green-500/30 rounded-lg px-4 py-2">
          {success}
        </div>
      )}

      {/* Profile / Description */}
      <section className="rounded-2xl bg-slate-900 border border-slate-800 p-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold text-white">My Profile</h2>
          {!editingDesc && (
            <button
              type="button"
              onClick={() => setEditingDesc(true)}
              className="text-xs text-blue-400 hover:text-blue-300 underline"
            >
              Edit
            </button>
          )}
        </div>

        <div className="space-y-2 mb-3">
          <p className="text-slate-400 text-xs">
            Email: <span className="text-white">{user?.email}</span>
          </p>
          <p className="text-slate-400 text-xs">
            Role: <span className="text-white">{user?.role}</span>
          </p>
          {user?.tags?.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1">
              {user.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-2 py-0.5 rounded-full bg-blue-600/20 border border-blue-500/30 text-blue-300 text-xs"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {editingDesc ? (
          <div className="space-y-2">
            <label className="block text-xs text-slate-400">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Tell mentors about yourself, your goals, background..."
              className="w-full rounded-lg bg-slate-950 border border-slate-800 text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSaveDescription}
                disabled={savingDesc}
                className="rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white px-4 py-1.5 text-sm transition"
              >
                {savingDesc ? "Saving..." : "Save"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingDesc(false);
                  setDescription(user?.description || "");
                }}
                className="rounded-lg border border-slate-600 bg-slate-800 text-slate-300 px-4 py-1.5 text-sm hover:bg-slate-700 transition"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <p className="text-slate-300 text-sm">
            {description ? description : (
              <span className="text-slate-500 italic">
                No description yet. Click Edit to add one.
              </span>
            )}
          </p>
        )}
      </section>

      {/* Add availability form */}
      <section className="rounded-2xl bg-slate-900 border border-slate-800 p-6">
        <h2 className="text-lg font-semibold text-white mb-4">Add Availability</h2>
        <form onSubmit={handleAdd} className="flex flex-col gap-4 md:flex-row md:items-end md:flex-wrap">
          <div>
            <label className="block text-sm text-slate-400 mb-1">Timezone</label>
            <select
              value={displayTimezone}
              onChange={(e) => setDisplayTimezone(e.target.value)}
              className="rounded-lg bg-slate-950 border border-slate-800 text-white px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {TIMEZONE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm text-slate-400 mb-1">Date</label>
            <input
              type="date"
              value={date}
              min={today}
              onChange={(e) => setDate(e.target.value)}
              required
              className="rounded-lg bg-slate-950 border border-slate-800 text-white px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 [color-scheme:dark]"
            />
          </div>

          <div>
            <label className="block text-sm text-slate-400 mb-1">Start Time</label>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              required
              className="rounded-lg bg-slate-950 border border-slate-800 text-white px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 [color-scheme:dark]"
            />
          </div>

          <div>
            <label className="block text-sm text-slate-400 mb-1">End Time</label>
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              required
              className="rounded-lg bg-slate-950 border border-slate-800 text-white px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 [color-scheme:dark]"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium px-6 py-2 transition disabled:opacity-50"
          >
            {saving ? "Saving..." : "Add Slot"}
          </button>
        </form>
      </section>

      {/* Existing availability */}
      <section className="rounded-2xl bg-slate-900 border border-slate-800 p-6">
        <h2 className="text-lg font-semibold text-white mb-4">Your Availability</h2>
        {loading ? (
          <p className="text-slate-400">Loading...</p>
        ) : slots.length === 0 ? (
          <p className="text-slate-500">No availability added yet.</p>
        ) : (
          <div className="space-y-2">
            {slots.map((slot) => (
              <div
                key={slot.id}
                className="flex items-center justify-between rounded-lg bg-slate-800 border border-slate-700 px-4 py-3"
              >
                <div>
                  <p className="text-white font-medium">
                    {formatDisplay(slot.startTime, displayTimezone)}
                  </p>
                  <p className="text-slate-400 text-sm">
                    to {formatDisplay(slot.endTime, displayTimezone)} · {slot.timezone}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(slot.id)}
                  className="text-red-400 hover:text-red-300 text-sm font-medium transition"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}