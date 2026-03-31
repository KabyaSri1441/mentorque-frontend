import { useState, useEffect, useCallback, useMemo } from "react";
import { useAuth } from "../context/AuthContext";
import { listUsers } from "../api/users";
import { listMentors, getRecommendedMentors, updateMentor } from "../api/mentors";
import { listCallTypes } from "../api/callTypes";
import { getAvailabilityFor } from "../api/availability";
import { listCalls, createCall, deleteCall } from "../api/calls";

const TIMEZONE_OPTIONS = [
  { value: "UTC", label: "GMT (GMT+0)" },
  { value: "IST", label: "IST (GMT+5:30)" },
];

function formatTime(isoString, tz) {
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

function formatTimeOnly(isoString, tz) {
  try {
    return new Date(isoString).toLocaleTimeString("en-IN", {
      timeZone: tz === "IST" ? "Asia/Kolkata" : "UTC",
      timeStyle: "short",
    });
  } catch {
    return isoString;
  }
}

function slotsOverlap(aStart, aEnd, bStart, bEnd) {
  return new Date(aStart) < new Date(bEnd) && new Date(bStart) < new Date(aEnd);
}

export default function AdminDashboard() {
  const { user: authUser } = useAuth();
  const [tz, setTz] = useState("IST");
  const [activeTab, setActiveTab] = useState("users"); // users, mentors, availability, pending, scheduled

  // Data
  const [users, setUsers] = useState([]);
  const [mentors, setMentors] = useState([]);
  const [callTypes, setCallTypes] = useState([]);
  const [calls, setCalls] = useState([]);

  // Search
  const [userSearch, setUserSearch] = useState("");
  const [mentorSearch, setMentorSearch] = useState("");
  const [showUserDropdown, setShowUserDropdown] = useState(false);

  // Selections
  const [selectedUser, setSelectedUser] = useState(null);
  const [selectedCallType, setSelectedCallType] = useState(null);
  const [recommendedMentors, setRecommendedMentors] = useState([]);
  const [selectedMentor, setSelectedMentor] = useState(null);

  // Availability
  const [userAvailability, setUserAvailability] = useState([]);
  const [mentorAvailability, setMentorAvailability] = useState([]);

  // Booking form
  const [scheduledTime, setScheduledTime] = useState("");
  const [notes, setNotes] = useState("");

  // Edit mentor
  const [editingMentor, setEditingMentor] = useState(null);
  const [editTags, setEditTags] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [savingMentor, setSavingMentor] = useState(false);

  // UI state
  const [loadingRecommend, setLoadingRecommend] = useState(false);
  const [loadingBook, setLoadingBook] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  // Load base data
  useEffect(() => {
    Promise.all([listUsers(), listMentors(), listCallTypes(), listCalls()])
      .then(([u, m, ct, c]) => {
        setUsers(u);
        setMentors(m);
        setCallTypes(ct);
        setCalls(c);
      })
      .catch((e) => setError(e.message));
  }, []);

  // Load user availability when user selected
  useEffect(() => {
    if (!selectedUser) {
      setUserAvailability([]);
      return;
    }
    getAvailabilityFor({ userId: selectedUser.id })
      .then(setUserAvailability)
      .catch(() => setUserAvailability([]));
  }, [selectedUser]);

  // Load mentor availability when mentor selected
  useEffect(() => {
    if (!selectedMentor) {
      setMentorAvailability([]);
      return;
    }
    getAvailabilityFor({ mentorId: selectedMentor.id })
      .then(setMentorAvailability)
      .catch(() => setMentorAvailability([]));
  }, [selectedMentor]);

  useEffect(() => {
    const loadAllAvailability = async () => {
      try {
        const allAvail = await getAvailabilityFor({});
        setUserAvailability(allAvail || []);
      } catch (e) {
        console.error("Failed to load availability:", e);
      }
    };
    loadAllAvailability();
  }, []);

  // Get recommendations
  const handleGetRecommendations = useCallback(async () => {
    if (!selectedUser || !selectedCallType) return;
    setLoadingRecommend(true);
    setError("");
    setRecommendedMentors([]);
    setSelectedMentor(null);
    try {
      const recs = await getRecommendedMentors(selectedUser.id, selectedCallType.id);
      setRecommendedMentors(recs);
    } catch (e) {
      setError(e.message || "Failed to get recommendations");
    } finally {
      setLoadingRecommend(false);
    }
  }, [selectedUser, selectedCallType]);

  // Compute overlapping slots
  const overlappingSlots = useMemo(() => {
    if (!userAvailability.length || !mentorAvailability.length) return [];
    return userAvailability.filter((uSlot) =>
      mentorAvailability.some((mSlot) =>
        slotsOverlap(uSlot.startTime, uSlot.endTime, mSlot.startTime, mSlot.endTime)
      )
    );
  }, [userAvailability, mentorAvailability]);

  // Convert scheduledTime ISO to local datetime-local value in selected tz
  const scheduledTimeLocal = useMemo(() => {
    if (!scheduledTime) return "";
    try {
      return new Date(scheduledTime).toLocaleString("sv", {
        timeZone: tz === "IST" ? "Asia/Kolkata" : "UTC",
      }).slice(0, 16);
    } catch {
      return "";
    }
  }, [scheduledTime, tz]);

  // Filtered users and mentors for search
  const filteredUsers = useMemo(() => {
    if (!userSearch) return users;
    const q = userSearch.toLowerCase();
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const filteredMentors = useMemo(() => {
    if (!mentorSearch) return mentors;
    const q = mentorSearch.toLowerCase();
    return mentors.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q)
    );
  }, [mentors, mentorSearch]);

  // Book call
  const handleBook = async (e) => {
    e.preventDefault();
    if (!selectedUser || !selectedMentor || !selectedCallType || !scheduledTime) {
      setError("Please select user, mentor, call type, and a time slot.");
      return;
    }
    setLoadingBook(true);
    setError("");
    setSuccess("");
    try {
      await createCall({
        userId: selectedUser.id,
        mentorId: selectedMentor.id,
        callTypeId: selectedCallType.id,
        scheduledTime,
        notes,
      });
      setSuccess("Call booked successfully!");
      setScheduledTime("");
      setNotes("");
      const updated = await listCalls();
      setCalls(updated);
      setTimeout(() => setSuccess(""), 4000);
    } catch (e) {
      setError(e.message || "Failed to book call");
    } finally {
      setLoadingBook(false);
    }
  };

  const handleDeleteCall = async (id) => {
    try {
      await deleteCall(id);
      setCalls((prev) => prev.filter((c) => c.id !== id));
      setDeleteConfirm(null);
    } catch (e) {
      setError(e.message || "Failed to delete call");
    }
  };

  // Edit mentor handlers
  const handleEditMentor = (mentor) => {
    setEditingMentor(mentor);
    setEditTags((mentor.tags || []).join(", "));
    setEditDescription(mentor.description || "");
  };

  const handleSaveMentor = async () => {
    if (!editingMentor) return;
    setSavingMentor(true);
    setError("");
    try {
      const tags = editTags.split(",").map((t) => t.trim()).filter(Boolean);
      await updateMentor(editingMentor.id, { tags, description: editDescription });
      setRecommendedMentors((prev) =>
        prev.map((m) => m.id === editingMentor.id ? { ...m, tags, description: editDescription } : m)
      );
      setMentors((prev) =>
        prev.map((m) => m.id === editingMentor.id ? { ...m, tags, description: editDescription } : m)
      );
      if (selectedMentor?.id === editingMentor.id) {
        setSelectedMentor((prev) => ({ ...prev, tags, description: editDescription }));
      }
      setEditingMentor(null);
      setSuccess("Mentor updated successfully!");
      setTimeout(() => setSuccess(""), 3000);
    } catch (e) {
      setError(e.message || "Failed to update mentor");
    } finally {
      setSavingMentor(false);
    }
  };

  const pendingCalls = calls.filter((c) => c.status === "scheduled");
  const scheduledCalls = calls;

  const inputClass = "w-full rounded-lg bg-slate-950 border border-slate-800 text-white px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm";
  const labelClass = "block text-xs font-medium text-slate-400 mb-1";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold text-white">Admin Dashboard</h1>
        <p className="text-slate-400 mt-1">Manage mentoring calls and user-mentor matching</p>
      </div>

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

      {/* Timezone selector */}
      <div className="flex items-center gap-3">
        <label className="text-sm text-slate-400">Timezone:</label>
        <select
          value={tz}
          onChange={(e) => {
            setTz(e.target.value);
            setScheduledTime("");
          }}
          className="rounded-lg bg-slate-900 border border-slate-800 text-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          {TIMEZONE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <span className="text-slate-500 text-xs">
          All times displayed in {tz === "IST" ? "IST (GMT+5:30)" : "GMT (GMT+0)"}
        </span>
      </div>

      {/* TABS NAVIGATION */}
      <div className="border-b border-slate-700 flex gap-8 overflow-x-auto">
        <button
          onClick={() => setActiveTab("users")}
          className={`pb-4 font-medium transition whitespace-nowrap ${
            activeTab === "users"
              ? "border-b-2 border-blue-500 text-blue-400"
              : "text-slate-400 hover:text-slate-300"
          }`}
        >
          Users
        </button>
        <button
          onClick={() => setActiveTab("mentors")}
          className={`pb-4 font-medium transition whitespace-nowrap ${
            activeTab === "mentors"
              ? "border-b-2 border-blue-500 text-blue-400"
              : "text-slate-400 hover:text-slate-300"
          }`}
        >
          Mentors
        </button>
        <button
          onClick={() => setActiveTab("availability")}
          className={`pb-4 font-medium transition whitespace-nowrap ${
            activeTab === "availability"
              ? "border-b-2 border-blue-500 text-blue-400"
              : "text-slate-400 hover:text-slate-300"
          }`}
        >
          Availability
        </button>
        <button
          onClick={() => setActiveTab("pending")}
          className={`pb-4 font-medium transition whitespace-nowrap ${
            activeTab === "pending"
              ? "border-b-2 border-blue-500 text-blue-400"
              : "text-slate-400 hover:text-slate-300"
          }`}
        >
          Pending Calls
        </button>
        <button
          onClick={() => setActiveTab("scheduled")}
          className={`pb-4 font-medium transition whitespace-nowrap ${
            activeTab === "scheduled"
              ? "border-b-2 border-blue-500 text-blue-400"
              : "text-slate-400 hover:text-slate-300"
          }`}
        >
          Scheduled Meetings
        </button>
      </div>

      {/* ========== USERS TAB ========== */}
      {activeTab === "users" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* COLUMN 1: User Selection & Call Type */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <h2 className="text-base font-semibold text-white">1. Select User & Call Type</h2>

            {/* Searchable user input */}
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <label className={labelClass}>User</label>
              <input
                type="text"
                value={userSearch}
                onChange={(e) => {
                  setUserSearch(e.target.value);
                  setShowUserDropdown(true);
                  if (!e.target.value) {
                    setSelectedUser(null);
                    setRecommendedMentors([]);
                    setSelectedMentor(null);
                    setScheduledTime("");
                  }
                }}
                onFocus={() => setShowUserDropdown(true)}
                placeholder="Search by name or email..."
                className={inputClass}
                autoComplete="off"
              />
              {showUserDropdown && (
                <div className="absolute z-20 w-full mt-1 rounded-lg bg-slate-800 border border-slate-700 shadow-xl max-h-52 overflow-y-auto">
                  {filteredUsers.length === 0 ? (
                    <p className="px-3 py-2 text-slate-500 text-sm">No users found</p>
                  ) : (
                    filteredUsers.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onMouseDown={() => {
                          setSelectedUser(u);
                          setUserSearch(`${u.name} (${u.email})`);
                          setShowUserDropdown(false);
                          setRecommendedMentors([]);
                          setSelectedMentor(null);
                          setScheduledTime("");
                        }}
                        className={`w-full text-left px-3 py-2 text-sm hover:bg-slate-700 transition ${
                          selectedUser?.id === u.id ? "bg-slate-700 text-white" : "text-white"
                        }`}
                      >
                        {u.name} <span className="text-slate-400 text-xs">{u.email}</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Selected user info */}
            {selectedUser && (
              <div className="rounded-lg bg-slate-800 border border-slate-700 p-3 space-y-2">
                <p className="text-white text-sm font-medium">{selectedUser.name}</p>
                <p className="text-slate-400 text-xs">{selectedUser.email}</p>
                {selectedUser.description && (
                  <p className="text-slate-300 text-xs">{selectedUser.description}</p>
                )}
                {selectedUser.tags?.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {selectedUser.tags.map((tag) => (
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
            )}

            {/* Call Type */}
            <div>
              <label className={labelClass}>Call Type</label>
              <select
                value={selectedCallType?.id || ""}
                onChange={(e) => {
                  const ct = callTypes.find((x) => x.id === e.target.value) || null;
                  setSelectedCallType(ct);
                  setRecommendedMentors([]);
                  setSelectedMentor(null);
                  setScheduledTime("");
                }}
                className={inputClass}
              >
                <option value="">Select call type...</option>
                {callTypes.map((ct) => (
                  <option key={ct.id} value={ct.id}>
                    {ct.name}
                  </option>
                ))}
              </select>
            </div>

            {selectedCallType && (
              <div className="rounded-lg bg-slate-800 border border-slate-700 p-3">
                <p className="text-slate-300 text-xs">{selectedCallType.description}</p>
                {selectedCallType.defaultTags?.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {selectedCallType.defaultTags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-full bg-purple-600/20 border border-purple-500/30 text-purple-300 text-xs"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handleGetRecommendations}
              disabled={!selectedUser || !selectedCallType || loadingRecommend}
              className="w-full rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-medium py-2 text-sm transition"
            >
              {loadingRecommend ? "Finding mentors..." : "Get Recommendations →"}
            </button>
          </div>

          {/* COLUMN 2: Mentor Recommendations */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <h2 className="text-base font-semibold text-white">2. Select Mentor</h2>

            {recommendedMentors.length === 0 && !loadingRecommend && (
              <p className="text-slate-500 text-sm">
                {selectedUser && selectedCallType
                  ? "Click 'Get Recommendations' to see matched mentors."
                  : "Select a user and call type first."}
              </p>
            )}

            {loadingRecommend && <p className="text-slate-400 text-sm">Loading recommendations...</p>}

            <div className="space-y-2">
              {recommendedMentors.map((mentor) => (
                <div
                  key={mentor.id}
                  onClick={() => {
                    setSelectedMentor(mentor);
                    setScheduledTime("");
                  }}
                  className={`w-full text-left rounded-lg border p-3 transition cursor-pointer ${
                    selectedMentor?.id === mentor.id
                      ? "bg-blue-600/20 border-blue-500"
                      : "bg-slate-800 border-slate-700 hover:border-slate-500"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-white text-sm font-medium truncate">{mentor.name}</p>
                      <p className="text-slate-400 text-xs truncate">{mentor.email}</p>
                      {mentor.description && (
                        <p className="text-slate-300 text-xs mt-1 line-clamp-2">{mentor.description}</p>
                      )}
                      {mentor.tags?.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {mentor.tags.map((tag) => (
                            <span key={tag} className="px-1.5 py-0.5 rounded-full bg-slate-700 text-slate-300 text-xs">
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="shrink-0 text-right flex flex-col items-end gap-1">
                      <span className="text-xs font-semibold text-emerald-400">Score: {mentor.score}</span>
                      <p className="text-xs text-slate-500">{mentor.availabilityCount} slots</p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEditMentor(mentor);
                        }}
                        className="text-xs text-blue-400 hover:text-blue-300 underline mt-1"
                      >
                        Edit
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* COLUMN 3: Book Call */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <h2 className="text-base font-semibold text-white">3. Book Call</h2>

            {/* Overlapping slots */}
            {selectedUser && selectedMentor && (
              <div>
                <p className={labelClass}>Overlapping Availability</p>
                {overlappingSlots.length === 0 ? (
                  <p className="text-slate-500 text-xs">No overlapping slots found.</p>
                ) : (
                  <div className="space-y-1 max-h-48 overflow-y-auto">
                    {overlappingSlots.map((slot) => (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => setScheduledTime(slot.startTime)}
                        className={`w-full text-left rounded-lg border px-3 py-2 text-xs transition ${
                          scheduledTime === slot.startTime
                            ? "bg-emerald-600/20 border-emerald-500 text-emerald-300"
                            : "bg-slate-800 border-slate-700 hover:border-slate-500 text-slate-300"
                        }`}
                      >
                        {formatTime(slot.startTime, tz)} → {formatTimeOnly(slot.endTime, tz)}
                        <span className="ml-2 text-slate-500">({slot.timezone || tz})</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleBook} className="space-y-3">
              <div>
                <label className={labelClass}>
                  Scheduled Time ({tz === "IST" ? "IST" : "GMT"})
                </label>
                <input
                  type="datetime-local"
                  value={scheduledTimeLocal}
                  onChange={(e) => {
                    if (!e.target.value) {
                      setScheduledTime("");
                      return;
                    }
                    const tzOffset = tz === "IST" ? "+05:30" : "+00:00";
                    setScheduledTime(`${e.target.value}:00${tzOffset}`);
                  }}
                  className={`${inputClass} [color-scheme:dark]`}
                />
                <p className="text-slate-500 text-xs mt-1">Or click an overlapping slot above to auto-fill.</p>
              </div>

              <div>
                <label className={labelClass}>Notes (optional)</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder="Any notes for this call..."
                  className={inputClass}
                />
              </div>

              {/* Summary */}
              {selectedUser && selectedMentor && selectedCallType && (
                <div className="rounded-lg bg-slate-800 border border-slate-700 p-3 text-xs space-y-1">
                  <p className="text-slate-400">
                    User: <span className="text-white">{selectedUser.name}</span>
                  </p>
                  <p className="text-slate-400">
                    Mentor: <span className="text-white">{selectedMentor.name}</span>
                  </p>
                  <p className="text-slate-400">
                    Call Type: <span className="text-white">{selectedCallType.name}</span>
                  </p>
                  {scheduledTime && (
                    <p className="text-slate-400">
                      Time:{" "}
                      <span className="text-emerald-400">
                        {formatTime(scheduledTime, tz)} ({tz === "IST" ? "IST" : "GMT"})
                      </span>
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loadingBook || !selectedUser || !selectedMentor || !selectedCallType || !scheduledTime}
                className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-medium py-2 text-sm transition"
              >
                {loadingBook ? "Booking..." : "Book Call"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ========== MENTORS TAB ========== */}
      {activeTab === "mentors" && (
        <div>
          <input
            type="text"
            placeholder="Search mentors by name or email..."
            value={mentorSearch}
            onChange={(e) => setMentorSearch(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 rounded px-4 py-2 mb-4"
          />

          <div className="grid gap-4">
            {filteredMentors.map((mentor) => (
              <div key={mentor.id} className="bg-slate-800 border border-slate-700 p-4 rounded">
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <h3 className="font-bold">{mentor.name}</h3>
                    <p className="text-sm text-slate-400">{mentor.email}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {mentor.tags?.map((tag) => (
                        <span key={tag} className="text-xs bg-slate-700 px-2 py-1 rounded">
                          {tag}
                        </span>
                      ))}
                    </div>
                    {mentor.description && (
                      <p className="text-sm text-slate-300 mt-2">{mentor.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleEditMentor(mentor)}
                    className="text-blue-400 hover:text-blue-300 text-sm underline ml-4"
                  >
                    Edit
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========== AVAILABILITY TAB ========== */}
      {activeTab === "availability" && (
        <div>
          <div className="bg-slate-800 border border-slate-700 p-4 rounded">
            <div className="grid grid-cols-2 gap-6">
              <div>
                <h3 className="font-bold mb-3">User Availability</h3>
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {users.map((u) => {
                    const userAvail = userAvailability.filter((a) => a.userId === u.id);
                    return (
                      <div key={u.id} className="bg-slate-700 p-2 rounded text-sm">
                        <p className="font-medium">{u.name}</p>
                        <p className="text-xs text-slate-400">{userAvail.length} slots</p>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div>
                <h3 className="font-bold mb-3">Mentor Availability</h3>
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {mentors.map((m) => {
                    const mentorAvail = userAvailability.filter((a) => a.mentorId === m.id);
                    return (
                      <div key={m.id} className="bg-slate-700 p-2 rounded text-sm">
                        <p className="font-medium">{m.name}</p>
                        <p className="text-xs text-slate-400">{mentorAvail.length} slots</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========== PENDING CALLS TAB ========== */}
      {activeTab === "pending" && (
        <div>
          <h2 className="text-xl font-bold mb-4">Pending Calls ({pendingCalls.length})</h2>
          <div className="grid gap-4">
            {pendingCalls.map((call) => (
              <div key={call.id} className="bg-slate-800 border border-yellow-600 p-4 rounded">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-bold">{call.callType.name}</h3>
                    <p className="text-sm">
                      {call.user.name} → {call.mentor.name}
                    </p>
                    <p className="text-sm text-slate-400">{formatTime(call.scheduledTime, tz)}</p>
                  </div>
                  <span className="bg-yellow-600 px-3 py-1 rounded text-sm font-medium">{call.status}</span>
                </div>
              </div>
            ))}
            {pendingCalls.length === 0 && <p className="text-slate-400">No pending calls</p>}
          </div>
        </div>
      )}

      {/* ========== SCHEDULED CALLS TAB ========== */}
      {activeTab === "scheduled" && (
        <div>
          <h2 className="text-xl font-bold mb-4">Scheduled Meetings ({scheduledCalls.length})</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700 text-left">
                  <th className="pb-3 pr-4 text-slate-400 font-medium">User</th>
                  <th className="pb-3 pr-4 text-slate-400 font-medium">Mentor</th>
                  <th className="pb-3 pr-4 text-slate-400 font-medium">Call Type</th>
                  <th className="pb-3 pr-4 text-slate-400 font-medium">Time ({tz === "IST" ? "IST" : "GMT"})</th>
                  <th className="pb-3 pr-4 text-slate-400 font-medium">Status</th>
                  <th className="pb-3 text-slate-400 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {scheduledCalls.map((call) => (
                  <tr key={call.id}>
                    <td className="py-3 pr-4 text-white">{call.user?.name || "—"}</td>
                    <td className="py-3 pr-4 text-white">{call.mentor?.name || "—"}</td>
                    <td className="py-3 pr-4 text-slate-300">{call.callType?.name || "—"}</td>
                    <td className="py-3 pr-4 text-slate-300">{formatTime(call.scheduledTime, tz)}</td>
                    <td className="py-3 pr-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          call.status === "scheduled"
                            ? "bg-blue-600/20 text-blue-300"
                            : call.status === "completed"
                            ? "bg-green-600/20 text-green-300"
                            : "bg-red-600/20 text-red-300"
                        }`}
                      >
                        {call.status}
                      </span>
                    </td>
                    <td className="py-3">
                      <button
                        type="button"
                        onClick={() => setDeleteConfirm(call.id)}
                        className="text-red-400 hover:text-red-300 text-xs font-medium"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {scheduledCalls.length === 0 && <p className="text-slate-400 mt-4">No scheduled meetings</p>}
        </div>
      )}

      {/* Edit mentor modal */}
      {editingMentor && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="rounded-2xl bg-slate-900 border border-slate-800 shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-semibold text-white mb-1">Edit Mentor</h3>
            <p className="text-slate-400 text-sm mb-4">
              {editingMentor.name} · {editingMentor.email}
            </p>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Tags <span className="text-slate-500">(comma separated)</span>
                </label>
                <input
                  type="text"
                  value={editTags}
                  onChange={(e) => setEditTags(e.target.value)}
                  placeholder="e.g. communication, big-tech, senior"
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {editTags && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {editTags
                      .split(",")
                      .map((t) => t.trim())
                      .filter(Boolean)
                      .map((tag) => (
                        <span key={tag} className="px-2 py-0.5 rounded-full bg-slate-700 text-slate-300 text-xs">
                          {tag}
                        </span>
                      ))}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Description</label>
                <textarea
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  rows={3}
                  placeholder="Mentor bio / expertise..."
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div className="flex gap-2 justify-end mt-5">
              <button
                type="button"
                onClick={() => setEditingMentor(null)}
                className="rounded-lg border border-slate-600 bg-slate-800 text-slate-300 px-4 py-2 text-sm hover:bg-slate-700 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveMentor}
                disabled={savingMentor}
                className="rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white px-4 py-2 text-sm transition"
              >
                {savingMentor ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="rounded-2xl bg-slate-900 border border-slate-800 shadow-xl max-w-sm w-full p-6">
            <h3 className="text-lg font-semibold text-white mb-2">Delete Call?</h3>
            <p className="text-slate-400 text-sm mb-4">This action cannot be undone.</p>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="rounded-lg border border-slate-600 bg-slate-800 text-slate-300 px-4 py-2 text-sm hover:bg-slate-700 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteCall(deleteConfirm)}
                className="rounded-lg bg-red-600 hover:bg-red-500 text-white px-4 py-2 text-sm transition"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
