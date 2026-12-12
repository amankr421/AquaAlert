import { useEffect, useState } from "react";
import axios from "axios";
import { API } from "../lib";
import { authHeader } from "../lib/auth";

const initialForm = {
  name: "",
  villageName: "",
  issueType: "Leakage",
  description: "",
};

export default function FeedbackPage({ mode = "admin", tankCode = "" }) {
  const [form, setForm] = useState(initialForm);
  const [feedback, setFeedback] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  const isPublic = mode === "public";

  const loadFeedback = async () => {
    try {
      const { data } = await axios.get(`${API}/api/feedback`, { headers: authHeader() });
      setFeedback(data);
    } catch {
      setError("Unable to load feedback");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isPublic) loadFeedback();
    else setLoading(false);
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setReceipt("");
    setSubmitting(true);
    try {
      const endpoint = tankCode ? `/api/public/tanks/${encodeURIComponent(tankCode)}/feedback` : "/api/feedback";
      const payload = tankCode ? { name: form.name, issueType: form.issueType, description: form.description } : form;
      const { data } = await axios.post(`${API}${endpoint}`, payload);
      setReceipt(data.id);
      setForm(initialForm);
      if (!isPublic) await loadFeedback();
    } catch (failure) {
      setError(failure.response?.data?.error || "Unable to submit feedback");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit} className="glass p-5 space-y-4">
        <div>
          <h2 className="font-display text-2xl font-bold">Community complaints</h2>
          <p className="text-sm text-white/60">Report water-related issues from the village and track them for admin review.</p>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <label className="block text-sm">
            <span className="mb-1 block text-white/70">Name</span>
            <input name="name" value={form.name} onChange={handleChange} required className="w-full rounded-xl border border-white/10 bg-slate-900/70 px-3 py-2.5 outline-none focus:border-cyan-400" placeholder="Your name" />
          </label>

          {!tankCode && <label className="block text-sm">
            <span className="mb-1 block text-white/70">Village Name</span>
            <input name="villageName" value={form.villageName} onChange={handleChange} required className="w-full rounded-xl border border-white/10 bg-slate-900/70 px-3 py-2.5 outline-none focus:border-cyan-400" placeholder="Village name" />
          </label>}
        </div>

        <label className="block text-sm">
          <span className="mb-1 block text-white/70">Issue Type</span>
          <select name="issueType" value={form.issueType} onChange={handleChange} className="w-full rounded-xl border border-white/10 bg-slate-900/70 px-3 py-2.5 outline-none focus:border-cyan-400">
            <option value="Leakage">Leakage</option>
            <option value="Dirty Water">Dirty Water</option>
            <option value="No Water">No Water</option>
          </select>
        </label>

        <label className="block text-sm">
          <span className="mb-1 block text-white/70">Description</span>
          <textarea name="description" value={form.description} onChange={handleChange} required rows={4} className="w-full rounded-xl border border-white/10 bg-slate-900/70 px-3 py-2.5 outline-none focus:border-cyan-400" placeholder="Describe the issue in detail" />
        </label>

        <button type="submit" disabled={submitting} className="btn bg-cyan-400 hover:bg-cyan-300 text-slate-900 disabled:opacity-60">
          {submitting ? "Submitting..." : "Submit complaint"}
        </button>
        {receipt && <p role="status">Feedback received. Reference: {receipt}</p>}
        {error && <p role="alert">{error}</p>}
      </form>

      {!isPublic && <section className="glass overflow-hidden">
        <div className="border-b border-white/10 px-5 py-4">
          <h3 className="font-display text-xl font-bold">Received complaints</h3>
        </div>

        {loading ? (
          <div className="p-5 text-sm text-white/60">Loading feedback…</div>
        ) : feedback.length === 0 ? (
          <div className="p-5 text-sm text-white/60">No complaints submitted yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-white/5 text-white/70">
                <tr>
                  <th className="px-5 py-3 font-medium">Name</th>
                  <th className="px-5 py-3 font-medium">Village</th>
                  <th className="px-5 py-3 font-medium">Issue</th>
                  <th className="px-5 py-3 font-medium">Description</th>
                  <th className="px-5 py-3 font-medium">Submitted</th>
                </tr>
              </thead>
              <tbody>
                {feedback.map((item) => (
                  <tr key={item._id} className="border-t border-white/10 align-top">
                    <td className="px-5 py-3">{item.name}</td>
                    <td className="px-5 py-3">{item.villageName}</td>
                    <td className="px-5 py-3">{item.issueType}</td>
                    <td className="px-5 py-3 max-w-xs">{item.description}</td>
                    <td className="px-5 py-3 whitespace-nowrap">{new Date(item.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>}
    </div>
  );
}
