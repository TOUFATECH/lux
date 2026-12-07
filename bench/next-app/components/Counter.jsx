"use client";
import { useState } from "react";
export default function Counter({ start = 0 }) {
  const [count, setCount] = useState(start);
  return (<div><p>Valeur : <strong data-testid="count">{count}</strong> — double : {count * 2}</p>
    <button type="button" onClick={() => setCount(count - 1)} aria-label="Diminuer">−</button>{" "}
    <button type="button" onClick={() => setCount(count + 1)} aria-label="Augmenter">+</button></div>);
}
