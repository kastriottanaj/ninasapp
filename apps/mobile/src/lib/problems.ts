import type { MenuItem, Problem } from '@/api/types';
import { sq } from '@/i18n/sq';

/** Turns server quote problems into Albanian guidance. */
export function problemMessages(problems: Problem[], index: Map<number, MenuItem>): string[] {
  return problems.map((p) => {
    if (p.code === 'item_unavailable') return sq.problems.item_unavailable(p.name ?? index.get(p.menu_item_id ?? -1)?.name ?? '');
    return sq.problems[p.code];
  });
}
