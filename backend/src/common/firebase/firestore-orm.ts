import * as crypto from 'crypto';
import { Firestore } from 'firebase-admin/firestore';
import {
  FindManyOptions,
  FindOneOptions,
  FindOperator,
  FindOptionsWhere,
  In,
  getMetadataArgsStorage,
} from 'typeorm';

type Constructor<T = any> = new (...args: any[]) => T;

interface ColumnMeta {
  propertyName: string;
  mode?: string;
  type?: any;
  defaultValue?: any;
  hasDefault: boolean;
  select: boolean;
  isPrimary: boolean;
  isGeneratedUuid: boolean;
}

interface RelationMeta {
  propertyName: string;
  relationType: 'one-to-one' | 'many-to-one' | 'one-to-many' | 'many-to-many';
  targetEntity: Constructor;
  inverseSideProperty?: string;
  joinColumnName?: string;
  referencedColumnName?: string;
}

interface EntityMetaInfo {
  entity: Constructor;
  tableName: string;
  columns: ColumnMeta[];
  primaryColumns: string[];
  relations: RelationMeta[];
}

const metaCache = new Map<Constructor, EntityMetaInfo>();

function resolveTargetEntity(typeOrFn: any): Constructor | null {
  if (typeof typeOrFn !== 'function') return null;
  if (typeOrFn.prototype && Object.getOwnPropertyNames(typeOrFn.prototype).length > 0) {
    // Check if registered in TypeORM tables
    const tables = getMetadataArgsStorage().tables;
    if (tables.some((t) => t.target === typeOrFn)) {
      return typeOrFn;
    }
  }
  try {
    const resolved = typeOrFn();
    return typeof resolved === 'function' ? resolved : null;
  } catch {
    return typeOrFn;
  }
}

function extractInverseProperty(inverseSide: any): string | undefined {
  if (typeof inverseSide === 'string') return inverseSide;
  if (typeof inverseSide === 'function') {
    const src = inverseSide.toString();
    const match = src.match(/\.([a-zA-Z0-9_]+)\b/);
    return match?.[1];
  }
  return undefined;
}

export function getEntityMeta(entity: Constructor): EntityMetaInfo {
  const cached = metaCache.get(entity);
  if (cached) return cached;

  const storage = getMetadataArgsStorage();
  const table = storage.tables.find((t) => t.target === entity);
  const tableName = table?.name || entity.name.toLowerCase();

  const genCols = new Set(
    storage.generations
      .filter((g) => g.target === entity)
      .map((g) => g.propertyName),
  );

  const columns: ColumnMeta[] = storage.columns
    .filter((c) => c.target === entity)
    .map((c) => {
      const opts = c.options || {};
      const isPrimary = Boolean(opts.primary) || c.mode === 'objectId';
      let defaultValue = opts.default;
      if (typeof defaultValue === 'function') {
        try {
          const val = defaultValue();
          defaultValue = val === "'{}'" ? [] : val;
        } catch {
          defaultValue = undefined;
        }
      }
      return {
        propertyName: c.propertyName,
        mode: c.mode,
        type: opts.type,
        defaultValue,
        hasDefault: Object.prototype.hasOwnProperty.call(opts, 'default'),
        select: opts.select !== false,
        isPrimary,
        isGeneratedUuid: isPrimary && genCols.has(c.propertyName),
      };
    });

  const primaryColumns = columns.filter((c) => c.isPrimary).map((c) => c.propertyName);
  if (primaryColumns.length === 0 && columns.some((c) => c.propertyName === 'id')) {
    primaryColumns.push('id');
  }

  const joinCols = storage.joinColumns.filter((jc) => jc.target === entity);
  const relations: RelationMeta[] = storage.relations
    .filter((r) => r.target === entity)
    .map((r) => {
      const targetEntity = resolveTargetEntity(r.type) || Object;
      const jc = joinCols.find((j) => j.propertyName === r.propertyName);
      return {
        propertyName: r.propertyName,
        relationType: r.relationType,
        targetEntity,
        inverseSideProperty: extractInverseProperty(r.inverseSideProperty),
        joinColumnName: jc?.name,
        referencedColumnName: jc?.referencedColumnName || 'id',
      };
    });

  const info: EntityMetaInfo = {
    entity,
    tableName,
    columns,
    primaryColumns,
    relations,
  };
  metaCache.set(entity, info);
  return info;
}

function serializeValue(val: any): any {
  if (val === undefined) return null;
  if (val === null) return null;
  if (val instanceof Date) return { __scType: 'Date', iso: val.toISOString() };
  if (Buffer.isBuffer(val)) return { __scType: 'Buffer', base64: val.toString('base64') };
  if (Array.isArray(val)) return val.map((item) => serializeValue(item));
  if (typeof val === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) out[k] = serializeValue(v);
    }
    return out;
  }
  return val;
}

function deserializeValue(val: any, col?: ColumnMeta): any {
  if (val === null || val === undefined) return val ?? null;
  if (typeof val === 'object' && val !== null) {
    if (val.__scType === 'Date' && typeof val.iso === 'string') {
      return new Date(val.iso);
    }
    if (val.__scType === 'Buffer' && typeof val.base64 === 'string') {
      return Buffer.from(val.base64, 'base64');
    }
    if (typeof val.toDate === 'function') {
      return val.toDate();
    }
    if (val instanceof Uint8Array && !Buffer.isBuffer(val)) {
      return Buffer.from(val);
    }
    if (Array.isArray(val)) {
      return val.map((item) => deserializeValue(item));
    }
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = deserializeValue(v);
    }
    return out;
  }
  if (
    typeof val === 'string' &&
    col &&
    (col.mode === 'createDate' ||
      col.mode === 'updateDate' ||
      col.type === 'timestamptz' ||
      col.type === 'timestamp' ||
      col.type === 'date')
  ) {
    const parsed = new Date(val);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return val;
}

function cloneDefault(val: any): any {
  if (val === undefined) return undefined;
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) return [...val];
  return { ...val };
}

function compareValues(a: any, b: any): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return -1;
  if (b === null || b === undefined) return 1;
  const va = a instanceof Date ? a.getTime() : a;
  const vb = b instanceof Date ? b.getTime() : b;
  if (va < vb) return -1;
  if (va > vb) return 1;
  return 0;
}

function normalizeComparable(v: any): any {
  if (v instanceof Date) return v.getTime();
  return v;
}

function likeToRegex(pattern: string, caseInsensitive: boolean): RegExp {
  const escaped = String(pattern)
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/%/g, '.*')
    .replace(/_/g, '.');
  return new RegExp(`^${escaped}$`, caseInsensitive ? 'is' : 's');
}

function matchFindOperator(fieldVal: any, op: FindOperator<any>): boolean {
  const type = (op as any)._type ?? op.type;
  const value = (op as any)._value ?? op.value;

  switch (type) {
    case 'isNull':
      return fieldVal === null || fieldVal === undefined;
    case 'not':
      if (value && typeof value === 'object' && '_type' in value) {
        return !matchFindOperator(fieldVal, value);
      }
      return normalizeComparable(fieldVal) !== normalizeComparable(value);
    case 'in':
      return Array.isArray(value) && value.some((v) => normalizeComparable(v) === normalizeComparable(fieldVal));
    case 'lessThan':
      return fieldVal !== null && fieldVal !== undefined && compareValues(fieldVal, value) < 0;
    case 'lessThanOrEqual':
      return fieldVal !== null && fieldVal !== undefined && compareValues(fieldVal, value) <= 0;
    case 'moreThan':
      return fieldVal !== null && fieldVal !== undefined && compareValues(fieldVal, value) > 0;
    case 'moreThanOrEqual':
      return fieldVal !== null && fieldVal !== undefined && compareValues(fieldVal, value) >= 0;
    case 'between':
      return (
        Array.isArray(value) &&
        value.length === 2 &&
        compareValues(fieldVal, value[0]) >= 0 &&
        compareValues(fieldVal, value[1]) <= 0
      );
    case 'ilike':
      return fieldVal != null && likeToRegex(String(value), true).test(String(fieldVal));
    case 'like':
      return fieldVal != null && likeToRegex(String(value), false).test(String(fieldVal));
    case 'equal':
      return normalizeComparable(fieldVal) === normalizeComparable(value);
    default:
      return normalizeComparable(fieldVal) === normalizeComparable(value);
  }
}

function isPlainObject(v: any): boolean {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !Buffer.isBuffer(v);
}

function normalizeRelationsOption(relations: any): Record<string, any> {
  if (!relations) return {};
  if (Array.isArray(relations)) {
    const out: Record<string, any> = {};
    for (const path of relations) {
      const parts = String(path).split('.');
      let cur = out;
      for (let i = 0; i < parts.length; i++) {
        const key = parts[i];
        if (i === parts.length - 1) {
          if (!cur[key]) cur[key] = true;
        } else {
          if (!cur[key] || cur[key] === true) cur[key] = {};
          cur = cur[key];
        }
      }
    }
    return out;
  }
  return relations;
}

function normalizeSelectOption(select: any): Set<string> | null {
  if (!select) return null;
  if (Array.isArray(select)) return new Set(select.map(String));
  if (isPlainObject(select)) {
    const keys = Object.entries(select)
      .filter(([, v]) => Boolean(v))
      .map(([k]) => k);
    return new Set(keys);
  }
  return null;
}

// ============================================================================
// SQL-like WHERE expression parser & evaluator for TypeORM createQueryBuilder
// ============================================================================

interface WhereClause {
  sql: string;
  params: Record<string, any>;
}

interface JoinSpec {
  type: 'left' | 'inner';
  relationPath?: string; // e.g. 'a.topic'
  entityClass?: Constructor;
  alias: string;
  select: boolean;
  onCondition?: string;
  onParams?: Record<string, any>;
}

function splitTopLevel(expr: string, keyword: 'AND' | 'OR'): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inSingle = false;
  let start = 0;
  const upper = expr.toUpperCase();
  const kwLen = keyword.length;

  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === "'" && expr[i - 1] !== '\\') {
      inSingle = !inSingle;
      continue;
    }
    if (inSingle) continue;
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0) {
      const prevOk = i === 0 || /\s|\)/.test(expr[i - 1]);
      const nextOk = i + kwLen < expr.length && /\s|\(/.test(expr[i + kwLen]);
      if (prevOk && nextOk && upper.slice(i, i + kwLen) === keyword) {
        parts.push(expr.slice(start, i).trim());
        i += kwLen - 1;
        start = i + 1;
      }
    }
  }
  const tail = expr.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function stripOuterParens(expr: string): string {
  let s = expr.trim();
  while (s.startsWith('(') && s.endsWith(')')) {
    let depth = 0;
    let inSingle = false;
    let matchedEnd = -1;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === "'" && s[i - 1] !== '\\') inSingle = !inSingle;
      if (inSingle) continue;
      if (ch === '(') depth++;
      else if (ch === ')') {
        depth--;
        if (depth === 0) {
          matchedEnd = i;
          break;
        }
      }
    }
    if (matchedEnd === s.length - 1) {
      s = s.slice(1, -1).trim();
    } else {
      break;
    }
  }
  return s;
}

function resolveExpressionValue(
  token: string,
  rowContext: Record<string, any>,
  params: Record<string, any>,
): any {
  const t = token.trim();
  if (t.startsWith(':...')) {
    return params[t.slice(4)];
  }
  if (t.startsWith(':')) {
    return params[t.slice(1)];
  }
  if (t.startsWith("'") && t.endsWith("'")) {
    return t.slice(1, -1).replace(/''/g, "'");
  }
  if (/^-?\d+(\.\d+)?$/.test(t)) {
    return Number(t);
  }
  if (t.toLowerCase() === 'true') return true;
  if (t.toLowerCase() === 'false') return false;
  if (t.toLowerCase() === 'null') return null;

  const lowerMatch = t.match(/^LOWER\((.+)\)$/i);
  if (lowerMatch) {
    const inner = resolveExpressionValue(lowerMatch[1], rowContext, params);
    return inner == null ? '' : String(inner).toLowerCase();
  }

  const coalMatch = t.match(/^COALESCE\((.+)\)$/i);
  if (coalMatch) {
    const args = coalMatch[1].split(',').map((a) => resolveExpressionValue(a, rowContext, params));
    for (const a of args) {
      if (a !== null && a !== undefined) return a;
    }
    return null;
  }

  // Alias.property lookup
  if (/^[a-zA-Z_][a-zA-Z0-9_]*\.[a-zA-Z_][a-zA-Z0-9_]*$/.test(t)) {
    const [alias, prop] = t.split('.');
    const target = rowContext[alias];
    return target ? target[prop] : undefined;
  }

  return t;
}

function evaluateWhereSql(
  rawSql: string,
  rowContext: Record<string, any>,
  params: Record<string, any>,
): boolean {
  const sql = stripOuterParens(rawSql);
  if (!sql) return true;

  const orParts = splitTopLevel(sql, 'OR');
  if (orParts.length > 1) {
    return orParts.some((p) => evaluateWhereSql(p, rowContext, params));
  }

  const andParts = splitTopLevel(sql, 'AND');
  if (andParts.length > 1) {
    return andParts.every((p) => evaluateWhereSql(p, rowContext, params));
  }

  // IS NOT NULL
  const isNotNull = sql.match(/^(.+?)\s+IS\s+NOT\s+NULL$/i);
  if (isNotNull) {
    const val = resolveExpressionValue(isNotNull[1], rowContext, params);
    return val !== null && val !== undefined;
  }

  // IS NULL
  const isNull = sql.match(/^(.+?)\s+IS\s+NULL$/i);
  if (isNull) {
    const val = resolveExpressionValue(isNull[1], rowContext, params);
    return val === null || val === undefined;
  }

  // IN (...)
  const inMatch = sql.match(/^(.+?)\s+IN\s*\((.+)\)$/i);
  if (inMatch) {
    const left = resolveExpressionValue(inMatch[1], rowContext, params);
    const rightToken = inMatch[2].trim();
    const listVal = rightToken.startsWith(':...')
      ? params[rightToken.slice(4)]
      : rightToken.split(',').map((s) => resolveExpressionValue(s, rowContext, params));
    return (
      Array.isArray(listVal) &&
      listVal.some((item) => normalizeComparable(item) === normalizeComparable(left))
    );
  }

  // ILIKE / LIKE
  const likeMatch = sql.match(/^(.+?)\s+(ILIKE|LIKE)\s+(.+)$/i);
  if (likeMatch) {
    const left = resolveExpressionValue(likeMatch[1], rowContext, params);
    const op = likeMatch[2].toUpperCase();
    const right = resolveExpressionValue(likeMatch[3], rowContext, params);
    if (left == null || right == null) return false;
    return likeToRegex(String(right), op === 'ILIKE').test(String(left));
  }

  // Binary comparison: !=, <>, >=, <=, =, >, <
  const cmpMatch = sql.match(/^(.+?)\s*(!=|<>|>=|<=|=|>|<)\s*(.+)$/);
  if (cmpMatch) {
    const left = resolveExpressionValue(cmpMatch[1], rowContext, params);
    const op = cmpMatch[2];
    const right = resolveExpressionValue(cmpMatch[3], rowContext, params);
    switch (op) {
      case '=':
        return normalizeComparable(left) === normalizeComparable(right);
      case '!=':
      case '<>':
        return normalizeComparable(left) !== normalizeComparable(right);
      case '>':
        return left != null && right != null && compareValues(left, right) > 0;
      case '>=':
        return left != null && right != null && compareValues(left, right) >= 0;
      case '<':
        return left != null && right != null && compareValues(left, right) < 0;
      case '<=':
        return left != null && right != null && compareValues(left, right) <= 0;
    }
  }

  return true;
}

// ============================================================================
// Firestore QueryBuilder
// ============================================================================

export class FirestoreQueryBuilder<T extends Record<string, any>> {
  private selectedColumns: Set<string> | null = null;
  private addedSelects = new Set<string>();
  private rawSelectSpecs: Array<{ expr: string; alias?: string }> = [];
  private groupByExpr: string | null = null;
  private joins: JoinSpec[] = [];
  private whereClauses: WhereClause[] = [];
  private orders: Array<{ field: string; dir: 'ASC' | 'DESC' }> = [];
  private takeCount?: number;
  private skipCount = 0;

  constructor(
    private readonly repo: FirestoreRepository<T>,
    private readonly rootAlias: string,
  ) {}

  select(selection?: string | string[], selectionAliasName?: string): this {
    if (!selection) {
      this.selectedColumns = null;
      return this;
    }
    if (typeof selection === 'string') {
      this.rawSelectSpecs = [{ expr: selection, alias: selectionAliasName }];
      this.selectedColumns = new Set([selection]);
    } else {
      this.selectedColumns = new Set(selection);
    }
    return this;
  }

  addSelect(selection: string, selectionAliasName?: string): this {
    this.rawSelectSpecs.push({ expr: selection, alias: selectionAliasName });
    const parts = selection.split('.');
    this.addedSelects.add(parts.length === 2 ? parts[1] : selection);
    return this;
  }

  groupBy(expr: string): this {
    this.groupByExpr = expr;
    return this;
  }

  leftJoin(
    relationOrEntity: string | Constructor,
    alias: string,
    condition?: string,
    params?: Record<string, any>,
  ): this {
    if (typeof relationOrEntity === 'string') {
      this.joins.push({ type: 'left', relationPath: relationOrEntity, alias, select: false });
    } else {
      this.joins.push({
        type: 'left',
        entityClass: relationOrEntity,
        alias,
        select: false,
        onCondition: condition,
        onParams: params,
      });
    }
    return this;
  }

  leftJoinAndSelect(relationPath: string, alias: string): this {
    this.joins.push({ type: 'left', relationPath, alias, select: true });
    return this;
  }

  innerJoin(
    relationOrEntity: string | Constructor,
    alias: string,
    condition?: string,
    params?: Record<string, any>,
  ): this {
    if (typeof relationOrEntity === 'string') {
      this.joins.push({ type: 'inner', relationPath: relationOrEntity, alias, select: false });
    } else {
      this.joins.push({
        type: 'inner',
        entityClass: relationOrEntity,
        alias,
        select: false,
        onCondition: condition,
        onParams: params,
      });
    }
    return this;
  }

  innerJoinAndSelect(relationPath: string, alias: string): this {
    this.joins.push({ type: 'inner', relationPath, alias, select: true });
    return this;
  }

  where(sql: string, params: Record<string, any> = {}): this {
    this.whereClauses = [{ sql, params }];
    return this;
  }

  andWhere(sql: string, params: Record<string, any> = {}): this {
    this.whereClauses.push({ sql, params });
    return this;
  }

  orWhere(sql: string, params: Record<string, any> = {}): this {
    if (this.whereClauses.length === 0) {
      this.whereClauses.push({ sql, params });
    } else {
      const prev = this.whereClauses.pop()!;
      this.whereClauses.push({
        sql: `(${prev.sql}) OR (${sql})`,
        params: { ...prev.params, ...params },
      });
    }
    return this;
  }

  orderBy(field: string, dir: 'ASC' | 'DESC' = 'ASC'): this {
    this.orders = [{ field, dir }];
    return this;
  }

  addOrderBy(field: string, dir: 'ASC' | 'DESC' = 'ASC'): this {
    this.orders.push({ field, dir });
    return this;
  }

  take(n: number): this {
    this.takeCount = n;
    return this;
  }

  limit(n: number): this {
    this.takeCount = n;
    return this;
  }

  skip(n: number): this {
    this.skipCount = n;
    return this;
  }

  offset(n: number): this {
    this.skipCount = n;
    return this;
  }

  private async evaluateRows(): Promise<{ entities: T[]; contexts: Array<Record<string, any>> }> {
    const allRoot = await this.repo.loadAllRows({ includeHidden: true });

    // Preload ad-hoc joined entity tables if any
    const adHocTables = new Map<string, any[]>();
    for (const j of this.joins) {
      if (j.entityClass) {
        const jRepo = this.repo.dataSource.getRepository(j.entityClass);
        adHocTables.set(j.alias, await jRepo.loadAllRows({ includeHidden: true }));
      }
    }

    // Build nested relations spec from relationPath joins
    const relSpec: Record<string, any> = {};
    const aliasToPath = new Map<string, string>();
    aliasToPath.set(this.rootAlias, '');

    for (const j of this.joins) {
      if (!j.relationPath) continue;
      const [parentAlias, prop] = j.relationPath.split('.');
      const parentPath = aliasToPath.get(parentAlias) ?? '';
      const fullPath = parentPath ? `${parentPath}.${prop}` : prop;
      aliasToPath.set(j.alias, fullPath);

      const parts = fullPath.split('.');
      let cur = relSpec;
      for (let i = 0; i < parts.length; i++) {
        const k = parts[i];
        if (i === parts.length - 1) {
          if (!cur[k]) cur[k] = true;
        } else {
          if (!cur[k] || cur[k] === true) cur[k] = {};
          cur = cur[k];
        }
      }
    }

    const hydratedRoots = await this.repo.hydrateRelations(allRoot, relSpec);

    // Filter rows by inner joins & WHERE clauses
    const matchedContexts: Array<Record<string, any>> = [];
    const matchedEntities: T[] = [];

    for (const rootRow of hydratedRoots) {
      // Build alias -> object(s) context
      let contexts: Array<Record<string, any>> = [{ [this.rootAlias]: rootRow }];

      let innerJoinFailed = false;
      for (const j of this.joins) {
        if (j.relationPath) {
          const [parentAlias, prop] = j.relationPath.split('.');
          const nextContexts: Array<Record<string, any>> = [];
          for (const ctx of contexts) {
            const parentObj = ctx[parentAlias];
            const val = parentObj ? parentObj[prop] : undefined;
            if (Array.isArray(val)) {
              if (val.length === 0) {
                if (j.type === 'left') {
                  nextContexts.push({ ...ctx, [j.alias]: null });
                }
              } else {
                for (const item of val) {
                  nextContexts.push({ ...ctx, [j.alias]: item });
                }
              }
            } else if (val == null) {
              if (j.type === 'left') {
                nextContexts.push({ ...ctx, [j.alias]: null });
              }
            } else {
              nextContexts.push({ ...ctx, [j.alias]: val });
            }
          }
          contexts = nextContexts;
          if (contexts.length === 0) {
            innerJoinFailed = true;
            break;
          }
        } else if (j.entityClass) {
          const candidates = adHocTables.get(j.alias) || [];
          const nextContexts: Array<Record<string, any>> = [];
          for (const ctx of contexts) {
            let matchedAny = false;
            for (const cand of candidates) {
              const testCtx = { ...ctx, [j.alias]: cand };
              if (!j.onCondition || evaluateWhereSql(j.onCondition, testCtx, j.onParams || {})) {
                nextContexts.push(testCtx);
                matchedAny = true;
              }
            }
            if (!matchedAny && j.type === 'left') {
              nextContexts.push({ ...ctx, [j.alias]: null });
            }
          }
          contexts = nextContexts;
          if (contexts.length === 0) {
            innerJoinFailed = true;
            break;
          }
        }
      }

      if (innerJoinFailed) continue;

      const passing = contexts.filter((ctx) =>
        this.whereClauses.every((wc) => evaluateWhereSql(wc.sql, ctx, wc.params)),
      );
      if (passing.length > 0) {
        matchedContexts.push(...passing);
        matchedEntities.push(rootRow);
      }
    }

    // Ordering
    if (this.orders.length > 0) {
      const sortFn = (ctxA: Record<string, any>, ctxB: Record<string, any>) => {
        for (const o of this.orders) {
          const parts = o.field.split('.');
          const valA = parts.length === 2 ? ctxA[parts[0]]?.[parts[1]] : ctxA[this.rootAlias]?.[o.field];
          const valB = parts.length === 2 ? ctxB[parts[0]]?.[parts[1]] : ctxB[this.rootAlias]?.[o.field];
          const cmp = compareValues(valA, valB);
          if (cmp !== 0) return o.dir === 'DESC' ? -cmp : cmp;
        }
        return 0;
      };

      const paired = matchedContexts.map((ctx) => ({ ctx, entity: ctx[this.rootAlias] as T }));
      paired.sort((a, b) => sortFn(a.ctx, b.ctx));

      // Deduplicate root entities in order when one-to-many joins expanded contexts
      const seenIds = new Set<any>();
      const orderedEntities: T[] = [];
      for (const p of paired) {
        const key = this.repo.docIdFor(p.entity);
        if (!seenIds.has(key)) {
          seenIds.add(key);
          orderedEntities.push(p.entity);
        }
      }
      return {
        entities: orderedEntities.map((e) => this.repo.applyColumnVisibility(e, this.addedSelects)),
        contexts: paired.map((p) => p.ctx),
      };
    }

    return {
      entities: matchedEntities.map((e) => this.repo.applyColumnVisibility(e, this.addedSelects)),
      contexts: matchedContexts,
    };
  }

  async getMany(): Promise<T[]> {
    const { entities } = await this.evaluateRows();
    const start = this.skipCount || 0;
    const end = this.takeCount !== undefined ? start + this.takeCount : undefined;
    return entities.slice(start, end);
  }

  async getOne(): Promise<T | null> {
    const list = await this.getMany();
    return list[0] ?? null;
  }

  async getManyAndCount(): Promise<[T[], number]> {
    const { entities } = await this.evaluateRows();
    const total = entities.length;
    const start = this.skipCount || 0;
    const end = this.takeCount !== undefined ? start + this.takeCount : undefined;
    return [entities.slice(start, end), total];
  }

  async getCount(): Promise<number> {
    const { entities } = await this.evaluateRows();
    return entities.length;
  }

  async getRawMany<R = Record<string, any>>(): Promise<R[]> {
    const { contexts } = await this.evaluateRows();
    if (this.groupByExpr) {
      const [alias, prop] = this.groupByExpr.split('.');
      const groups = new Map<any, Array<Record<string, any>>>();
      for (const ctx of contexts) {
        const key = prop ? ctx[alias]?.[prop] : ctx[this.rootAlias]?.[this.groupByExpr];
        const bucket = groups.get(key) || [];
        bucket.push(ctx);
        groups.set(key, bucket);
      }
      const results: any[] = [];
      for (const [, bucket] of groups.entries()) {
        const row: Record<string, any> = {};
        for (const spec of this.rawSelectSpecs) {
          const outKey = spec.alias || spec.expr.split('.').pop()!;
          if (/^COUNT\(/i.test(spec.expr.trim())) {
            row[outKey] = String(bucket.length);
          } else {
            const [a, p] = spec.expr.split('.');
            row[outKey] = p ? bucket[0]?.[a]?.[p] : bucket[0]?.[this.rootAlias]?.[spec.expr];
          }
        }
        results.push(row);
      }
      return results;
    }

    // Aggregate without groupBy (e.g. COALESCE(SUM(f.sizeBytes), 0))
    if (this.rawSelectSpecs.some((s) => /SUM\(/i.test(s.expr) || /COUNT\(/i.test(s.expr))) {
      const row: Record<string, any> = {};
      for (const spec of this.rawSelectSpecs) {
        const outKey = spec.alias || 'value';
        const sumMatch = spec.expr.match(/SUM\(([a-zA-Z0-9_]+\.[a-zA-Z0-9_]+)\)/i);
        if (sumMatch) {
          const [a, p] = sumMatch[1].split('.');
          const total = contexts.reduce((acc, ctx) => acc + Number(ctx[a]?.[p] ?? 0), 0);
          row[outKey] = String(total);
        } else if (/COUNT\(/i.test(spec.expr)) {
          row[outKey] = String(contexts.length);
        }
      }
      return [row as R];
    }

    return contexts.map((ctx) => {
      const row: Record<string, any> = {};
      for (const spec of this.rawSelectSpecs) {
        const outKey = spec.alias || spec.expr;
        const [a, p] = spec.expr.split('.');
        row[outKey] = p ? ctx[a]?.[p] : ctx[this.rootAlias]?.[spec.expr];
      }
      return row as R;
    });
  }

  async getRawOne<R = Record<string, any>>(): Promise<R | undefined> {
    const rows = await this.getRawMany<R>();
    return rows[0];
  }
}

// ============================================================================
// Firestore Repository & EntityManager
// ============================================================================

export class FirestoreRepository<T extends Record<string, any>> {
  readonly meta: EntityMetaInfo;
  private cachedRows: Map<string, T> | null = null;
  private cacheExpiresAt = 0;
  private inflightLoad: Promise<Map<string, T>> | null = null;
  private static readonly CACHE_TTL_MS = 5 * 60 * 1000;

  constructor(
    public readonly entityClass: Constructor<T>,
    public readonly dataSource: FirestoreDataSource,
  ) {
    this.meta = getEntityMeta(entityClass);
  }

  private cloneEntity(row: T): T {
    return Object.assign(new this.entityClass(), row);
  }

  invalidateCache() {
    this.cachedRows = null;
    this.cacheExpiresAt = 0;
  }

  private getCollection() {
    return this.dataSource
      .getFirestore()
      .collection('smartclass_db')
      .doc(this.meta.tableName)
      .collection('rows');
  }

  docIdFor(obj: Record<string, any>): string {
    const parts = this.meta.primaryColumns.map((col) => obj[col]);
    if (parts.every((p) => p !== undefined && p !== null && p !== '')) {
      return parts.map(String).join('__');
    }
    return crypto.randomUUID();
  }

  private hydrateEntity(raw: Record<string, any>): T {
    const instance = new this.entityClass();
    const colMap = new Map(this.meta.columns.map((c) => [c.propertyName, c]));
    for (const [k, v] of Object.entries(raw)) {
      if (k === '__docId') continue;
      (instance as any)[k] = deserializeValue(v, colMap.get(k));
    }
    return instance;
  }

  applyColumnVisibility(entity: T, extraVisible?: Set<string>, explicitSelect?: Set<string> | null): T {
    const hiddenCols = new Set(
      this.meta.columns.filter((c) => !c.select).map((c) => c.propertyName),
    );
    const out = Object.assign(new this.entityClass(), entity);
    for (const col of hiddenCols) {
      if (explicitSelect?.has(col)) continue;
      if (extraVisible?.has(col)) continue;
      delete (out as any)[col];
    }
    if (explicitSelect && explicitSelect.size > 0) {
      for (const k of Object.keys(out)) {
        if (!explicitSelect.has(k) && !this.meta.relations.some((r) => r.propertyName === k)) {
          delete (out as any)[k];
        }
      }
    }
    return out;
  }

  async loadAllRows(options?: { includeHidden?: boolean }): Promise<T[]> {
    const now = Date.now();
    if (this.cachedRows && this.cacheExpiresAt > now) {
      return Array.from(this.cachedRows.values()).map((r) => this.cloneEntity(r));
    }
    if (!this.inflightLoad) {
      this.inflightLoad = this.getCollection()
        .get()
        .then((snap) => {
          const map = new Map<string, T>();
          for (const doc of snap.docs) {
            const hydrated = this.hydrateEntity(doc.data());
            const id = this.docIdFor(hydrated) || doc.id;
            map.set(id, hydrated);
          }
          this.cachedRows = map;
          this.cacheExpiresAt = Date.now() + FirestoreRepository.CACHE_TTL_MS;
          return map;
        })
        .finally(() => {
          this.inflightLoad = null;
        });
    }
    const map = await this.inflightLoad;
    void options;
    return Array.from(map.values()).map((r) => this.cloneEntity(r));
  }

  private async matchWhere(row: T, where: FindOptionsWhere<T>): Promise<boolean> {
    for (const [key, expected] of Object.entries(where)) {
      if (expected === undefined) continue;
      const rel = this.meta.relations.find((r) => r.propertyName === key);
      if (rel && isPlainObject(expected)) {
        const related = await this.resolveSingleRelation(row, rel);
        if (!related) return false;
        const targetRepo = this.dataSource.getRepository(rel.targetEntity);
        const ok = await targetRepo.matchWhere(related, expected as any);
        if (!ok) return false;
        continue;
      }

      const actual = (row as any)[key];
      if (expected instanceof FindOperator || (isPlainObject(expected) && '_type' in expected)) {
        if (!matchFindOperator(actual, expected as any)) return false;
      } else if (expected === null) {
        if (actual !== null && actual !== undefined) return false;
      } else {
        if (normalizeComparable(actual) !== normalizeComparable(expected)) return false;
      }
    }
    return true;
  }

  private async resolveSingleRelation(row: T, rel: RelationMeta): Promise<any> {
    const targetRepo = this.dataSource.getRepository(rel.targetEntity);
    const targetRows = await targetRepo.loadAllRows({ includeHidden: true });

    if (rel.relationType === 'many-to-one' || (rel.relationType === 'one-to-one' && rel.joinColumnName)) {
      const fkCol = rel.joinColumnName || `${rel.propertyName}Id`;
      const fkVal = (row as any)[fkCol];
      if (fkVal == null) return null;
      const refCol = rel.referencedColumnName || 'id';
      const found = targetRows.find((tr) => normalizeComparable(tr[refCol]) === normalizeComparable(fkVal));
      return found ? targetRepo.applyColumnVisibility(found) : null;
    }

    if (rel.relationType === 'one-to-one') {
      const targetRel = targetRepo.meta.relations.find(
        (r) => r.targetEntity === this.entityClass && (r.propertyName === rel.inverseSideProperty || r.joinColumnName),
      );
      const fkCol = targetRel?.joinColumnName || `${this.meta.entity.name.toLowerCase()}Id`;
      const pkVal = (row as any)[this.meta.primaryColumns[0] || 'id'];
      const found = targetRows.find((tr) => normalizeComparable(tr[fkCol]) === normalizeComparable(pkVal));
      return found ? targetRepo.applyColumnVisibility(found) : null;
    }

    if (rel.relationType === 'one-to-many') {
      const targetRel = targetRepo.meta.relations.find(
        (r) => r.targetEntity === this.entityClass && (!rel.inverseSideProperty || r.propertyName === rel.inverseSideProperty),
      );
      const fkCol = targetRel?.joinColumnName || `${targetRel?.propertyName || this.meta.entity.name.toLowerCase()}Id`;
      const refCol = targetRel?.referencedColumnName || this.meta.primaryColumns[0] || 'id';
      const pkVal = (row as any)[refCol];
      return targetRows
        .filter((tr) => normalizeComparable(tr[fkCol]) === normalizeComparable(pkVal))
        .map((tr) => targetRepo.applyColumnVisibility(tr));
    }

    return null;
  }

  async hydrateRelations(rows: T[], relationsOpt: any): Promise<T[]> {
    const relTree = normalizeRelationsOption(relationsOpt);
    const relKeys = Object.keys(relTree);
    if (relKeys.length === 0 || rows.length === 0) return rows;

    const result: T[] = [];
    for (const row of rows) {
      const copy = Object.assign(new this.entityClass(), row);
      for (const relName of relKeys) {
        const rel = this.meta.relations.find((r) => r.propertyName === relName);
        if (!rel) continue;
        const resolved = await this.resolveSingleRelation(copy, rel);
        const subSpec = relTree[relName];
        if (resolved && isPlainObject(subSpec)) {
          const targetRepo = this.dataSource.getRepository(rel.targetEntity);
          if (Array.isArray(resolved)) {
            (copy as any)[relName] = await targetRepo.hydrateRelations(resolved, subSpec);
          } else {
            const [hydrated] = await targetRepo.hydrateRelations([resolved], subSpec);
            (copy as any)[relName] = hydrated;
          }
        } else {
          (copy as any)[relName] = resolved;
        }
      }
      result.push(copy);
    }
    return result;
  }

  private async filterRows(where?: FindOptionsWhere<T> | FindOptionsWhere<T>[]): Promise<T[]> {
    const all = await this.loadAllRows({ includeHidden: true });
    if (!where) return all;
    const whereList = Array.isArray(where) ? where : [where];
    if (whereList.length === 0) return all;

    const matched: T[] = [];
    for (const row of all) {
      let anyMatch = false;
      for (const cond of whereList) {
        if (await this.matchWhere(row, cond)) {
          anyMatch = true;
          break;
        }
      }
      if (anyMatch) matched.push(row);
    }
    return matched;
  }

  private sortRows(rows: T[], order?: Record<string, any>): T[] {
    if (!order) return rows;
    const entries = Object.entries(order);
    if (entries.length === 0) return rows;
    return [...rows].sort((a, b) => {
      for (const [key, dir] of entries) {
        const direction = typeof dir === 'string' ? dir.toUpperCase() : 'ASC';
        const cmp = compareValues((a as any)[key], (b as any)[key]);
        if (cmp !== 0) return direction === 'DESC' ? -cmp : cmp;
      }
      return 0;
    });
  }

  create(plain?: Partial<T>): T;
  create(plainArray: Partial<T>[]): T[];
  create(plainOrArray?: Partial<T> | Partial<T>[]): T | T[] {
    if (Array.isArray(plainOrArray)) {
      return plainOrArray.map((p) => this.create(p));
    }
    const instance = new this.entityClass();
    for (const col of this.meta.columns) {
      if (col.hasDefault) {
        (instance as any)[col.propertyName] = cloneDefault(col.defaultValue);
      }
    }
    if (plainOrArray) {
      for (const [k, v] of Object.entries(plainOrArray)) {
        if (v !== undefined) {
          (instance as any)[k] = v;
        }
      }
    }
    return instance;
  }

  private prepareForPersist(entity: Partial<T>): Record<string, any> {
    const now = new Date();
    const record: Record<string, any> = {};
    for (const col of this.meta.columns) {
      let val = (entity as any)[col.propertyName];
      if (val === undefined) {
        if (col.isGeneratedUuid) {
          val = crypto.randomUUID();
        } else if (col.mode === 'createDate' || col.mode === 'updateDate') {
          val = now;
        } else if (col.mode === 'version') {
          val = 1;
        } else if (col.hasDefault) {
          val = cloneDefault(col.defaultValue);
        } else {
          val = null;
        }
      } else if (col.mode === 'updateDate') {
        val = now;
      }
      (entity as any)[col.propertyName] = val;
      record[col.propertyName] = serializeValue(val);
    }

    // Preserve extra non-column properties? Only persist scalar columns, not relation objects
    for (const [k, v] of Object.entries(entity)) {
      if (Object.prototype.hasOwnProperty.call(record, k)) continue;
      if (this.meta.relations.some((r) => r.propertyName === k)) continue;
      if (v !== undefined && typeof v !== 'function') {
        record[k] = serializeValue(v);
      }
    }
    return record;
  }

  async save<E extends Partial<T>>(entity: E): Promise<E & T>;
  async save<E extends Partial<T>>(entities: E[]): Promise<Array<E & T>>;
  async save<E extends Partial<T>>(entityOrEntities: E | E[]): Promise<(E & T) | Array<E & T>> {
    if (Array.isArray(entityOrEntities)) {
      const out: Array<E & T> = [];
      for (const item of entityOrEntities) {
        out.push(await this.save(item));
      }
      return out;
    }
    const entity = entityOrEntities;
    // Apply defaults if raw object passed without .create()
    for (const col of this.meta.columns) {
      if ((entity as any)[col.propertyName] === undefined && col.hasDefault) {
        (entity as any)[col.propertyName] = cloneDefault(col.defaultValue);
      }
    }
    const record = this.prepareForPersist(entity);
    const docId = this.docIdFor(entity);
    if (this.meta.primaryColumns.length === 1 && !record[this.meta.primaryColumns[0]]) {
      record[this.meta.primaryColumns[0]] = docId;
      (entity as any)[this.meta.primaryColumns[0]] = docId;
    }
    await this.getCollection().doc(docId).set(record, { merge: true });
    if (this.cachedRows) {
      this.cachedRows.set(docId, this.cloneEntity(entity as unknown as T));
    }
    return entity as E & T;
  }

  async insert(entityOrEntities: Partial<T> | Partial<T>[]) {
    await this.save(entityOrEntities as any);
    return { identifiers: [], generatedMaps: [], raw: [] };
  }

  async upsert(entityOrEntities: Partial<T> | Partial<T>[], conflictPathsOrOptions: string[] | { conflictPaths: string[] }) {
    const items = Array.isArray(entityOrEntities) ? entityOrEntities : [entityOrEntities];
    const conflictCols = Array.isArray(conflictPathsOrOptions)
      ? conflictPathsOrOptions
      : conflictPathsOrOptions.conflictPaths;

    for (const item of items) {
      const where: Record<string, any> = {};
      for (const col of conflictCols) {
        where[col] = (item as any)[col];
      }
      const existing = await this.findOne({ where: where as any });
      if (existing) {
        const merged = Object.assign(existing, item);
        await this.save(merged);
      } else {
        await this.save(this.create(item));
      }
    }
    return { identifiers: [], generatedMaps: [], raw: [] };
  }

  async find(options?: FindManyOptions<T>): Promise<T[]> {
    let rows = await this.filterRows(options?.where);
    rows = this.sortRows(rows, options?.order as any);
    if (options?.skip) rows = rows.slice(options.skip);
    if (options?.take !== undefined) rows = rows.slice(0, options.take);
    rows = await this.hydrateRelations(rows, options?.relations);
    const explicitSelect = normalizeSelectOption(options?.select);
    return rows.map((r) => this.applyColumnVisibility(r, undefined, explicitSelect));
  }

  async findBy(where: FindOptionsWhere<T> | FindOptionsWhere<T>[]): Promise<T[]> {
    return this.find({ where });
  }

  async findOne(options: FindOneOptions<T>): Promise<T | null> {
    const rows = await this.find({ ...(options as FindManyOptions<T>), take: 1 });
    return rows[0] ?? null;
  }

  async findOneBy(where: FindOptionsWhere<T> | FindOptionsWhere<T>[]): Promise<T | null> {
    return this.findOne({ where });
  }

  async findAndCount(options?: FindManyOptions<T>): Promise<[T[], number]> {
    let rows = await this.filterRows(options?.where);
    const total = rows.length;
    rows = this.sortRows(rows, options?.order as any);
    if (options?.skip) rows = rows.slice(options.skip);
    if (options?.take !== undefined) rows = rows.slice(0, options.take);
    rows = await this.hydrateRelations(rows, options?.relations);
    const explicitSelect = normalizeSelectOption(options?.select);
    return [rows.map((r) => this.applyColumnVisibility(r, undefined, explicitSelect)), total];
  }

  async count(options?: FindManyOptions<T>): Promise<number> {
    const rows = await this.filterRows(options?.where);
    return rows.length;
  }

  async update(criteria: string | string[] | FindOptionsWhere<T>, partialEntity: Partial<T>) {
    const where: FindOptionsWhere<T> =
      typeof criteria === 'string'
        ? ({ [this.meta.primaryColumns[0] || 'id']: criteria } as any)
        : Array.isArray(criteria)
          ? ({ [this.meta.primaryColumns[0] || 'id']: In(criteria) } as any)
          : criteria;

    const rows = await this.filterRows(where);
    let affected = 0;
    const now = new Date();
    const updateDateCols = this.meta.columns.filter((c) => c.mode === 'updateDate');

    for (const row of rows) {
      const patch: Record<string, any> = {};
      for (const [k, v] of Object.entries(partialEntity)) {
        if (v !== undefined) {
          patch[k] = serializeValue(v);
        }
      }
      for (const uc of updateDateCols) {
        if (!(uc.propertyName in patch)) {
          patch[uc.propertyName] = serializeValue(now);
        }
      }
      const docId = this.docIdFor(row);
      await this.getCollection().doc(docId).set(patch, { merge: true });
      if (this.cachedRows) {
        const merged = this.cloneEntity(row);
        for (const [k, v] of Object.entries(partialEntity)) {
          if (v !== undefined) (merged as any)[k] = v;
        }
        for (const uc of updateDateCols) {
          if ((partialEntity as any)[uc.propertyName] === undefined) {
            (merged as any)[uc.propertyName] = now;
          }
        }
        this.cachedRows.set(docId, merged);
      }
      affected++;
    }
    return { affected, raw: [], generatedMaps: [] };
  }

  async delete(criteria: string | string[] | FindOptionsWhere<T>) {
    const where: FindOptionsWhere<T> =
      typeof criteria === 'string'
        ? ({ [this.meta.primaryColumns[0] || 'id']: criteria } as any)
        : Array.isArray(criteria)
          ? ({ [this.meta.primaryColumns[0] || 'id']: In(criteria) } as any)
          : criteria;

    const rows = await this.filterRows(where);
    let affected = 0;
    for (const row of rows) {
      const docId = this.docIdFor(row);
      await this.getCollection().doc(docId).delete();
      this.cachedRows?.delete(docId);
      affected++;
    }
    return { affected, raw: [] };
  }

  async remove(entityOrEntities: T | T[]): Promise<T | T[]> {
    const items = Array.isArray(entityOrEntities) ? entityOrEntities : [entityOrEntities];
    for (const item of items) {
      const docId = this.docIdFor(item);
      await this.getCollection().doc(docId).delete();
      this.cachedRows?.delete(docId);
    }
    return entityOrEntities;
  }

  createQueryBuilder(alias = 'entity'): FirestoreQueryBuilder<T> {
    return new FirestoreQueryBuilder<T>(this, alias);
  }
}

export class FirestoreEntityManager {
  constructor(private readonly dataSource: FirestoreDataSource) {}

  getRepository<T extends Record<string, any>>(entity: Constructor<T>): FirestoreRepository<T> {
    return this.dataSource.getRepository(entity);
  }

  create<T extends Record<string, any>>(entity: Constructor<T>, plain?: Partial<T>): T {
    return this.getRepository(entity).create(plain);
  }

  save<T extends Record<string, any>>(entityOrClass: T | Constructor<T>, maybeEntity?: Partial<T>): Promise<any> {
    if (typeof entityOrClass === 'function') {
      return this.getRepository(entityOrClass).save(maybeEntity as any);
    }
    return this.getRepository(entityOrClass.constructor as Constructor<T>).save(entityOrClass);
  }

  find<T extends Record<string, any>>(entity: Constructor<T>, options?: FindManyOptions<T>): Promise<T[]> {
    return this.getRepository(entity).find(options);
  }

  findOne<T extends Record<string, any>>(entity: Constructor<T>, options: FindOneOptions<T>): Promise<T | null> {
    return this.getRepository(entity).findOne(options);
  }

  findBy<T extends Record<string, any>>(entity: Constructor<T>, where: FindOptionsWhere<T>): Promise<T[]> {
    return this.getRepository(entity).findBy(where);
  }

  findOneBy<T extends Record<string, any>>(entity: Constructor<T>, where: FindOptionsWhere<T>): Promise<T | null> {
    return this.getRepository(entity).findOneBy(where);
  }

  count<T extends Record<string, any>>(entity: Constructor<T>, options?: FindManyOptions<T>): Promise<number> {
    return this.getRepository(entity).count(options);
  }

  update<T extends Record<string, any>>(
    entity: Constructor<T>,
    criteria: string | string[] | FindOptionsWhere<T>,
    partialEntity: Partial<T>,
  ) {
    return this.getRepository(entity).update(criteria, partialEntity);
  }

  delete<T extends Record<string, any>>(
    entity: Constructor<T>,
    criteria: string | string[] | FindOptionsWhere<T>,
  ) {
    return this.getRepository(entity).delete(criteria);
  }

  remove<T extends Record<string, any>>(entity: T | T[]) {
    const first = Array.isArray(entity) ? entity[0] : entity;
    if (!first) return Promise.resolve(entity);
    return this.getRepository(first.constructor as Constructor<T>).remove(entity as any);
  }

  upsert<T extends Record<string, any>>(
    entity: Constructor<T>,
    entityOrEntities: Partial<T> | Partial<T>[],
    conflictPaths: string[] | { conflictPaths: string[] },
  ) {
    return this.getRepository(entity).upsert(entityOrEntities, conflictPaths);
  }

  createQueryBuilder<T extends Record<string, any>>(entity: Constructor<T>, alias: string) {
    return this.getRepository(entity).createQueryBuilder(alias);
  }
}

export class FirestoreDataSource {
  readonly options = { type: 'postgres' as const };
  readonly entityMetadatas: any[] = [];
  readonly isInitialized = true;
  readonly manager: FirestoreEntityManager;
  private readonly repos = new Map<Constructor, FirestoreRepository<any>>();

  constructor(private readonly firestoreProvider: () => Firestore) {
    this.manager = new FirestoreEntityManager(this);
  }

  getFirestore(): Firestore {
    return this.firestoreProvider();
  }

  getRepository<T extends Record<string, any>>(entity: Constructor<T>): FirestoreRepository<T> {
    let repo = this.repos.get(entity);
    if (!repo) {
      repo = new FirestoreRepository<T>(entity, this);
      this.repos.set(entity, repo);
    }
    return repo;
  }

  async transaction<R>(runInTransaction: (manager: FirestoreEntityManager) => Promise<R>): Promise<R> {
    return runInTransaction(this.manager);
  }

  async query(_sql?: string, _params?: any[]): Promise<any[]> {
    return [];
  }

  async destroy(): Promise<void> {
    this.repos.clear();
  }
}
