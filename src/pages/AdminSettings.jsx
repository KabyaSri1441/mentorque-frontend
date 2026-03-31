import { useAuth } from "../context/AuthContext";

export default function AdminSettings() {
  const { user, refreshUser } = useAuth();
  
  return (
    <div className="space-y-6 max-w-xl">
      <h1 className="text-xl font-semibold text-white">Admin Settings</h1>
    </div>
  );
}
