import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { API } from "../lib";
import { authHeader, clearStoredAuth, getStoredAuth } from "./auth";

export const publicApi = axios.create({ baseURL: API + "/api", timeout: 12000 });
export const staffApi = axios.create({ baseURL: API + "/api", timeout: 12000 });
staffApi.interceptors.request.use((request) => {
  Object.assign(request.headers, authHeader());
  return request;
});
staffApi.interceptors.response.use(undefined, (error) => {
  if (error.response?.status === 401) {
    const auth = getStoredAuth();
    if (auth && error.config?.headers?.Authorization === "Bearer " + auth.token) clearStoredAuth();
  }
  return Promise.reject(error);
});

export const errorMessage = (error) => error.response?.data?.error || "Could not reach AquaAlert. Please try again.";
export const query = (params) => new URLSearchParams(Object.entries(params).filter(([, value]) => value !== "" && value != null)).toString();

export function useQuery(path, { client = staffApi, refreshMs = 0 } = {}) {
  const [value, setValue] = useState({});
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((current) => current + 1), []);
  const replace = useCallback((data) => {
    setValue({ path, data });
    reload();
  }, [path, reload]);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    let timer;
    let inFlight = false;
    let nextDelay = refreshMs;
    setValue((previous) => previous.path === path ? previous : { path });
    async function load(initial = false) {
      if (inFlight || controller.signal.aborted) return;
      if (refreshMs && document.hidden && !initial) return;
      inFlight = true;
      try {
        const response = await client.get(path, { signal: controller.signal });
        if (!controller.signal.aborted) setValue({ path, data: response.data });
        nextDelay = refreshMs;
      } catch (error) {
        if (!controller.signal.aborted) setValue({ path, error });
        nextDelay = Math.min(refreshMs * 8, nextDelay * 2);
      } finally {
        inFlight = false;
        if (refreshMs && !document.hidden && !controller.signal.aborted) timer = setTimeout(load, nextDelay);
      }
    }
    function visibilityChanged() {
      clearTimeout(timer);
      if (!document.hidden) load();
    }
    if (refreshMs) document.addEventListener("visibilitychange", visibilityChanged);
    load(true);
    return () => {
      controller.abort();
      clearTimeout(timer);
      if (refreshMs) document.removeEventListener("visibilitychange", visibilityChanged);
    };
  }, [path, client, refreshMs, revision]);
  const current = value.path === path ? value : {};
  return { ...current, loading: Boolean(path && !current.data && !current.error), reload, replace };
}

export async function downloadCSV(filters) {
  const response = await staffApi.get("/export.csv?" + query(filters), { responseType: "blob" });
  const url = URL.createObjectURL(response.data);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "aquaalert_readings.csv";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
