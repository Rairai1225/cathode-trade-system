import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../api";

// Keep the list mounted while a field record or a follow-up action is open.
export default function useFieldRecordDialog(endpoint, fallback) {
  const [open, setOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const request = useRef(0);
  useEffect(() => () => { request.current += 1; }, []);

  async function load(item) {
    if (!item?.id) return;
    const token = ++request.current;
    setSelectedItem(item);
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest(`${endpoint}/${encodeURIComponent(item.id)}`);
      if (request.current === token) setDetail(data);
    } catch (failure) {
      if (request.current === token) {
        setDetail(null);
        setError(failure?.message || fallback);
      }
    } finally {
      if (request.current === token) setLoading(false);
    }
  }
  function show(item) {
    if (!item?.id) return;
    setDetail(null);
    setOpen(true);
    return load(item);
  }
  function close() {
    request.current += 1;
    setOpen(false);
    setLoading(false);
  }
  return { open, selectedItem, detail, setDetail, loading, error, show, close, load };
}
