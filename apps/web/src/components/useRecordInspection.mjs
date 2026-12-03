import { useEffect, useRef, useState } from "react";

export default function useRecordInspection(loadRecord) {
  const [open, setOpen] = useState(false);
  const latestRequest = useRef(0);

  useEffect(() => () => { latestRequest.current += 1; }, []);

  function inspect(record) {
    setOpen(true);
    return loadRecord(record);
  }

  function startRequest() {
    const version = ++latestRequest.current;
    return () => latestRequest.current === version;
  }

  return { open, inspect, close: () => setOpen(false), startRequest };
}
