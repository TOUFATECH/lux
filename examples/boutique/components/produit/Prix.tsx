import { formatPrix } from "../../lib/prix";

export default function Prix({ centimes }: { centimes: number }) {
  return <span class="prix">{formatPrix(centimes)}</span>;
}
