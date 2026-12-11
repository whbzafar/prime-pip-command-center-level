/** Minimal JSON-schema subset used for typed tool/operator ports. Fails closed. */
export type Schema =
  | { type: 'any' }
  | { type: 'string'; enum?: string[]; maxLength?: number }
  | { type: 'number'; min?: number; max?: number; integer?: boolean }
  | { type: 'boolean' }
  | { type: 'array'; items?: Schema; maxItems?: number }
  | { type: 'object'; properties?: Record<string, Schema>; required?: string[]; additional?: boolean };

export function validate(schema: Schema, v: unknown, path = '$'): string[] {
  const err: string[] = [];
  switch (schema.type) {
    case 'any': break;
    case 'string':
      if (typeof v !== 'string') err.push(`${path}: expected string`);
      else { if (schema.enum && !schema.enum.includes(v)) err.push(`${path}: not one of ${schema.enum.join('|')}`); if (schema.maxLength && v.length > schema.maxLength) err.push(`${path}: too long`); }
      break;
    case 'number':
      if (typeof v !== 'number' || !Number.isFinite(v)) err.push(`${path}: expected finite number`);
      else { if (schema.min !== undefined && v < schema.min) err.push(`${path}: below ${schema.min}`); if (schema.max !== undefined && v > schema.max) err.push(`${path}: above ${schema.max}`); if (schema.integer && !Number.isInteger(v)) err.push(`${path}: expected integer`); }
      break;
    case 'boolean': if (typeof v !== 'boolean') err.push(`${path}: expected boolean`); break;
    case 'array':
      if (!Array.isArray(v)) err.push(`${path}: expected array`);
      else { if (schema.maxItems !== undefined && v.length > schema.maxItems) err.push(`${path}: too many items`); if (schema.items) v.forEach((x, i) => err.push(...validate(schema.items!, x, `${path}[${i}]`))); }
      break;
    case 'object': {
      if (!v || typeof v !== 'object' || Array.isArray(v)) { err.push(`${path}: expected object`); break; }
      const o = v as Record<string, unknown>;
      for (const r of schema.required || []) if (!(r in o)) err.push(`${path}.${r}: required`);
      for (const [k, s] of Object.entries(schema.properties || {})) if (k in o) err.push(...validate(s, o[k], `${path}.${k}`));
      if (schema.additional === false) for (const k of Object.keys(o)) if (!schema.properties || !(k in schema.properties)) err.push(`${path}.${k}: unexpected field`);
      break;
    }
  }
  return err;
}
