import type { ColliderBox, RectBounds } from '../types/game.types';

export interface Vec2Point {
  x: number;
  z: number;
}

export interface SeparationNeighbor {
  id: string;
  x: number;
  z: number;
}

const DIRS_8: ReadonlyArray<[number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

/**
 * Ultra-fast 2D Grid A* Pathfinding Engine (0.5m resolution) with:
 * - Auto-baked walkability grid from static AABB colliders inflated by +0.45m margin
 * - Zero-allocation typed-array A* with binary min-heap & anti-corner-cutting
 * - Line-of-sight string-pulling waypoint smoothing
 * - Soft Boids separation force helper so NPCs gracefully sidestep each other
 */
export class GridPathfinder {
  private cellSize = 0.5;
  private minX = -16.2;
  private minZ = -13.2;
  private cols = 1;
  private rows = 1;
  private grid = new Uint8Array(1);
  private bakedBoxes: readonly ColliderBox[] = [];

  // Reusable A* buffers (zero GC pressure per query!)
  private gScore = new Float32Array(1);
  private cameFrom = new Int32Array(1);
  private openStamp = new Uint32Array(1);
  private closedStamp = new Uint32Array(1);
  private heapNodes = new Int32Array(1);
  private heapF = new Float32Array(1);
  private currentStamp = 1;

  private readonly rawIndices: number[] = [];

  public bake(
    bounds: RectBounds,
    boxes: readonly ColliderBox[],
    cellSize = 0.5,
    inflationMargin = 0.45,
  ): void {
    this.cellSize = cellSize;
    this.minX = bounds.minX;
    this.minZ = bounds.minZ;
    this.bakedBoxes = boxes;
    this.cols = Math.max(1, Math.ceil((bounds.maxX - bounds.minX) / cellSize));
    this.rows = Math.max(1, Math.ceil((bounds.maxZ - bounds.minZ) / cellSize));

    const total = this.cols * this.rows;
    this.grid = new Uint8Array(total);
    this.gScore = new Float32Array(total);
    this.cameFrom = new Int32Array(total);
    this.openStamp = new Uint32Array(total);
    this.closedStamp = new Uint32Array(total);
    this.heapNodes = new Int32Array(total * 2);
    this.heapF = new Float32Array(total * 2);
    this.currentStamp = 1;

    const borderMinX = bounds.minX + inflationMargin;
    const borderMaxX = bounds.maxX - inflationMargin;
    const borderMinZ = bounds.minZ + inflationMargin;
    const borderMaxZ = bounds.maxZ - inflationMargin;

    for (let r = 0; r < this.rows; r++) {
      const wz = this.minZ + (r + 0.5) * cellSize;
      for (let c = 0; c < this.cols; c++) {
        const wx = this.minX + (c + 0.5) * cellSize;
        const idx = r * this.cols + c;

        // Venue perimeter margin
        if (wx < borderMinX || wx > borderMaxX || wz < borderMinZ || wz > borderMaxZ) {
          this.grid[idx] = 1;
          continue;
        }

        // Inflated static AABB colliders
        let blocked = false;
        for (let i = 0; i < boxes.length; i++) {
          const b = boxes[i];
          if (
            wx >= b.minX - inflationMargin &&
            wx <= b.maxX + inflationMargin &&
            wz >= b.minZ - inflationMargin &&
            wz <= b.maxZ + inflationMargin
          ) {
            blocked = true;
            break;
          }
        }
        this.grid[idx] = blocked ? 1 : 0;
      }
    }
  }

  public isCellWalkable(col: number, row: number): boolean {
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return false;
    return this.grid[row * this.cols + col] === 0;
  }

  public worldToCol(x: number): number {
    return Math.max(0, Math.min(this.cols - 1, Math.floor((x - this.minX) / this.cellSize)));
  }

  public worldToRow(z: number): number {
    return Math.max(0, Math.min(this.rows - 1, Math.floor((z - this.minZ) / this.cellSize)));
  }

  public colToWorldX(col: number): number {
    return this.minX + (col + 0.5) * this.cellSize;
  }

  public rowToWorldZ(row: number): number {
    return this.minZ + (row + 0.5) * this.cellSize;
  }

  /**
   * Computes a smoothed world-space path from (startX, startZ) to (goalX, goalZ)
   * writing waypoints into `outPath` (reuses array to minimize GC).
   */
  public findPath(
    startX: number,
    startZ: number,
    goalX: number,
    goalZ: number,
    outPath: Vec2Point[],
  ): boolean {
    outPath.length = 0;

    let sc = this.worldToCol(startX);
    let sr = this.worldToRow(startZ);
    let gc = this.worldToCol(goalX);
    let gr = this.worldToRow(goalZ);

    let startSnapped = false;
    if (!this.isCellWalkable(sc, sr)) {
      const snapped = this.findNearestWalkableCell(sc, sr, startX, startZ);
      if (!snapped) return false;
      sc = snapped.c;
      sr = snapped.r;
      startSnapped = true;
    }

    if (!this.isCellWalkable(gc, gr)) {
      const snapped = this.findNearestWalkableCell(gc, gr, goalX, goalZ);
      if (!snapped) return false;
      gc = snapped.c;
      gr = snapped.r;
    }

    if (startSnapped) {
      outPath.push({ x: this.colToWorldX(sc), z: this.rowToWorldZ(sr) });
    }

    // Fast path: direct clear walkability line on grid!
    if (this.hasGridLineOfSight(sc, sr, gc, gr)) {
      outPath.push({ x: this.colToWorldX(gc), z: this.rowToWorldZ(gr) });
      return true;
    }

    const startIdx = sr * this.cols + sc;
    const goalIdx = gr * this.cols + gc;

    this.currentStamp++;
    if (this.currentStamp >= 0xfffffff0) {
      this.openStamp.fill(0);
      this.closedStamp.fill(0);
      this.currentStamp = 1;
    }
    const stamp = this.currentStamp;

    let heapSize = 0;
    const pushHeap = (node: number, f: number) => {
      let i = heapSize++;
      this.heapNodes[i] = node;
      this.heapF[i] = f;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (this.heapF[p] <= this.heapF[i]) break;
        const tn = this.heapNodes[p];
        const tf = this.heapF[p];
        this.heapNodes[p] = this.heapNodes[i];
        this.heapF[p] = this.heapF[i];
        this.heapNodes[i] = tn;
        this.heapF[i] = tf;
        i = p;
      }
    };

    const popHeap = (): number => {
      const top = this.heapNodes[0];
      heapSize--;
      if (heapSize > 0) {
        this.heapNodes[0] = this.heapNodes[heapSize];
        this.heapF[0] = this.heapF[heapSize];
        let i = 0;
        while (true) {
          const l = (i << 1) + 1;
          const r = l + 1;
          let smallest = i;
          if (l < heapSize && this.heapF[l] < this.heapF[smallest]) smallest = l;
          if (r < heapSize && this.heapF[r] < this.heapF[smallest]) smallest = r;
          if (smallest === i) break;
          const tn = this.heapNodes[i];
          const tf = this.heapF[i];
          this.heapNodes[i] = this.heapNodes[smallest];
          this.heapF[i] = this.heapF[smallest];
          this.heapNodes[smallest] = tn;
          this.heapF[smallest] = tf;
          i = smallest;
        }
      }
      return top;
    };

    this.gScore[startIdx] = 0;
    this.cameFrom[startIdx] = -1;
    this.openStamp[startIdx] = stamp;
    pushHeap(startIdx, this.octileHeuristic(sc, sr, gc, gr));

    let found = false;
    let expanded = 0;
    const maxExpansions = 12000;

    while (heapSize > 0 && expanded < maxExpansions) {
      const cur = popHeap();
      if (this.closedStamp[cur] === stamp) continue;
      this.closedStamp[cur] = stamp;
      expanded++;

      if (cur === goalIdx) {
        found = true;
        break;
      }

      const cc = cur % this.cols;
      const cr = (cur / this.cols) | 0;
      const curG = this.gScore[cur];

      for (let d = 0; d < 8; d++) {
        const dc = DIRS_8[d][0];
        const dr = DIRS_8[d][1];
        const nc = cc + dc;
        const nr = cr + dr;

        if (!this.isCellWalkable(nc, nr)) continue;

        // Prevent corner-cutting around furniture/walls on diagonal steps
        if (dc !== 0 && dr !== 0) {
          if (!this.isCellWalkable(cc + dc, cr) || !this.isCellWalkable(cc, cr + dr)) {
            continue;
          }
        }

        const nIdx = nr * this.cols + nc;
        if (this.closedStamp[nIdx] === stamp) continue;

        const tentativeG = curG + DIRS_8[d][2];
        if (this.openStamp[nIdx] !== stamp || tentativeG < this.gScore[nIdx]) {
          this.openStamp[nIdx] = stamp;
          this.gScore[nIdx] = tentativeG;
          this.cameFrom[nIdx] = cur;
          pushHeap(nIdx, tentativeG + this.octileHeuristic(nc, nr, gc, gr));
        }
      }
    }

    if (!found) return false;

    // Reconstruct cell index chain from start -> goal
    this.rawIndices.length = 0;
    let node = goalIdx;
    while (node !== -1) {
      this.rawIndices.push(node);
      if (node === startIdx) break;
      node = this.cameFrom[node];
    }
    this.rawIndices.reverse();

    // Waypoint smoothing (string-pulling with grid line-of-sight!)
    let anchor = 0;
    const len = this.rawIndices.length;
    while (anchor < len - 1) {
      const ac = this.rawIndices[anchor] % this.cols;
      const ar = (this.rawIndices[anchor] / this.cols) | 0;

      let furthest = anchor + 1;
      for (let test = len - 1; test > anchor + 1; test--) {
        const tc = this.rawIndices[test] % this.cols;
        const tr = (this.rawIndices[test] / this.cols) | 0;
        if (this.hasGridLineOfSight(ac, ar, tc, tr)) {
          furthest = test;
          break;
        }
      }

      const fc = this.rawIndices[furthest] % this.cols;
      const fr = (this.rawIndices[furthest] / this.cols) | 0;
      outPath.push({
        x: this.colToWorldX(fc),
        z: this.rowToWorldZ(fr),
      });
      anchor = furthest;
    }

    return outPath.length > 0;
  }

  private octileHeuristic(c0: number, r0: number, c1: number, r1: number): number {
    const dx = Math.abs(c1 - c0);
    const dz = Math.abs(r1 - r0);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  }

  /**
   * World-space walkability line-of-sight check on the baked grid.
   * Used for auto-skipping intermediate waypoints when the path ahead is unobstructed.
   */
  public hasWorldLineOfSight(x0: number, z0: number, x1: number, z1: number): boolean {
    const c0 = this.worldToCol(x0);
    const r0 = this.worldToRow(z0);
    const c1 = this.worldToCol(x1);
    const r1 = this.worldToRow(z1);
    return this.hasGridLineOfSight(c0, r0, c1, r1);
  }

  /**
   * Finds the nearest open walkable world coordinate to (x, z).
   */
  public snapToWalkable(x: number, z: number, out: Vec2Point): boolean {
    const c = this.worldToCol(x);
    const r = this.worldToRow(z);
    if (this.isCellWalkable(c, r)) {
      out.x = this.colToWorldX(c);
      out.z = this.rowToWorldZ(r);
      return true;
    }
    const nearest = this.findNearestWalkableCell(c, r);
    if (!nearest) return false;
    out.x = this.colToWorldX(nearest.c);
    out.z = this.rowToWorldZ(nearest.r);
    return true;
  }

  /**
   * True supercover grid line-of-sight test with anti-corner-cutting + static AABB check
   * so smoothed diagonal waypoints & auto-skip NEVER clip through walls or furniture corners.
   */
  private hasGridLineOfSight(c0: number, r0: number, c1: number, r1: number): boolean {
    const dc = c1 - c0;
    const dr = r1 - r0;
    const steps = Math.max(Math.abs(dc), Math.abs(dr)) * 3;
    if (steps === 0) return this.isCellWalkable(c0, r0);

    let prevC = c0;
    let prevR = r0;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const fx = c0 + dc * t;
      const fz = r0 + dr * t;
      const c = Math.round(fx);
      const r = Math.round(fz);
      if (!this.isCellWalkable(c, r)) return false;
      // Block diagonal corner-cutting between two orthogonal blocked cells!
      if (c !== prevC && r !== prevR) {
        if (!this.isCellWalkable(prevC, r) || !this.isCellWalkable(c, prevR)) {
          return false;
        }
      }
      prevC = c;
      prevR = r;
    }

    // Final exact segment check against raw static AABBs so thin walls can never be bridged
    const wx0 = this.colToWorldX(c0);
    const wz0 = this.rowToWorldZ(r0);
    const wx1 = this.colToWorldX(c1);
    const wz1 = this.rowToWorldZ(r1);
    return this.hasDirectBoxClearance(wx0, wz0, wx1, wz1);
  }

  private hasDirectBoxClearance(x0: number, z0: number, x1: number, z1: number): boolean {
    const dx = x1 - x0;
    const dz = z1 - z0;
    for (let i = 0; i < this.bakedBoxes.length; i++) {
      const b = this.bakedBoxes[i];
      let tMin = 0;
      let tMax = 1;
      if (Math.abs(dx) < 1e-8) {
        if (x0 < b.minX || x0 > b.maxX) continue;
      } else {
        const invD = 1 / dx;
        let t1 = (b.minX - x0) * invD;
        let t2 = (b.maxX - x0) * invD;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }
      if (Math.abs(dz) < 1e-8) {
        if (z0 < b.minZ || z0 > b.maxZ) continue;
      } else {
        const invD = 1 / dz;
        let t1 = (b.minZ - z0) * invD;
        let t2 = (b.maxZ - z0) * invD;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }
      return false;
    }
    return true;
  }

  private findNearestWalkableCell(
    col: number,
    row: number,
    originX?: number,
    originZ?: number,
  ): { c: number; r: number } | null {
    const ox = originX ?? this.colToWorldX(col);
    const oz = originZ ?? this.rowToWorldZ(row);
    let fallback: { c: number; r: number } | null = null;
    for (let radius = 1; radius <= 7; radius++) {
      let bestC = -1;
      let bestR = -1;
      let bestDistSq = Infinity;
      for (let dr = -radius; dr <= radius; dr++) {
        for (let dc = -radius; dc <= radius; dc++) {
          if (Math.abs(dc) !== radius && Math.abs(dr) !== radius) continue;
          const nc = col + dc;
          const nr = row + dr;
          if (this.isCellWalkable(nc, nr)) {
            const wx = this.colToWorldX(nc);
            const wz = this.rowToWorldZ(nr);
            const dSq = dc * dc + dr * dr;
            if (!fallback) fallback = { c: nc, r: nr };
            // Prefer walkable cells on the SAME side of walls (never snap through a wall!)
            if (!this.hasDirectBoxClearance(ox, oz, wx, wz)) continue;
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              bestC = nc;
              bestR = nr;
            }
          }
        }
      }
      if (bestC !== -1) return { c: bestC, r: bestR };
    }
    return fallback;
  }
}

export type SteeringStatus = 'moving' | 'arrived' | 'stuck';

/**
 * Per-NPC throttled path follower + deadlock-free Boids separation + 1.5s Stuck Watchdog:
 * - Waypoint arrival threshold: 0.75m
 * - Auto-skips intermediate waypoints when grid line-of-sight to the next waypoint is unobstructed
 * - Boids separation capped at 35% of movement speed + consistent +0.15 right-hand bias on head-on encounters
 * - 1.5s Stuck Watchdog: if displacement < 0.25m while moving, clears path & signals caller to repick + wall-nudge
 */
export class NpcNavigator {
  public readonly path: Vec2Point[] = [];
  public pathIdx = 0;
  private repathCooldown = 0;
  private lastGoalX = Number.NaN;
  private lastGoalZ = Number.NaN;

  // 1.5-second Stuck Watchdog state
  private stuckTimer = 0;
  private stuckAnchorX = Number.NaN;
  private stuckAnchorZ = Number.NaN;

  public reset(): void {
    this.path.length = 0;
    this.pathIdx = 0;
    this.repathCooldown = 0;
    this.lastGoalX = Number.NaN;
    this.lastGoalZ = Number.NaN;
    this.stuckTimer = 0;
    this.stuckAnchorX = Number.NaN;
    this.stuckAnchorZ = Number.NaN;
  }

  /**
   * Computes smooth anti-nabrak velocity (vx, vz) along the A* path plus deadlock-free Boids separation.
   * Returns:
   * - 'arrived' when within arrivalThreshold (default 0.75m) of goal
   * - 'stuck' when 1.5s watchdog detects < 0.25m displacement (path cleared; caller should repick + nudge away from wall)
   * - 'moving' otherwise
   */
  public computeSteering(
    pathfinder: GridPathfinder,
    selfId: string,
    curX: number,
    curZ: number,
    goalX: number,
    goalZ: number,
    speed: number,
    dt: number,
    neighbors: readonly SeparationNeighbor[],
    outVel: Vec2Point,
    arrivalThreshold = 0.75,
  ): SteeringStatus {
    outVel.x = 0;
    outVel.z = 0;

    if (this.repathCooldown > 0) {
      this.repathCooldown = Math.max(0, this.repathCooldown - dt);
    }

    const goalDx = goalX - curX;
    const goalDz = goalZ - curZ;
    const goalDist = Math.hypot(goalDx, goalDz);
    if (goalDist <= arrivalThreshold) {
      this.path.length = 0;
      this.stuckTimer = 0;
      this.stuckAnchorX = Number.NaN;
      this.stuckAnchorZ = Number.NaN;
      return 'arrived';
    }

    // 1.5-Second Stuck Watchdog while in MOVE state
    if (Number.isNaN(this.stuckAnchorX)) {
      this.stuckAnchorX = curX;
      this.stuckAnchorZ = curZ;
      this.stuckTimer = 0;
    } else {
      this.stuckTimer += dt;
      if (this.stuckTimer >= 1.5) {
        const movedDist = Math.hypot(curX - this.stuckAnchorX, curZ - this.stuckAnchorZ);
        this.stuckAnchorX = curX;
        this.stuckAnchorZ = curZ;
        this.stuckTimer = 0;
        if (movedDist < 0.25) {
          this.path.length = 0;
          this.pathIdx = 0;
          this.repathCooldown = 0;
          this.lastGoalX = Number.NaN;
          this.lastGoalZ = Number.NaN;
          return 'stuck';
        }
      }
    }

    const goalMovedSq =
      (goalX - this.lastGoalX) * (goalX - this.lastGoalX) +
      (goalZ - this.lastGoalZ) * (goalZ - this.lastGoalZ);
    const needsPath =
      this.pathIdx >= this.path.length ||
      Number.isNaN(this.lastGoalX) ||
      goalMovedSq > 0.75 * 0.75;

    // Strictly throttle path recalculation to max once every 300ms!
    if (needsPath && this.repathCooldown <= 0) {
      this.repathCooldown = 0.3;
      this.lastGoalX = goalX;
      this.lastGoalZ = goalZ;
      this.pathIdx = 0;
      pathfinder.findPath(curX, curZ, goalX, goalZ, this.path);
    }

    // Advance through reached intermediate waypoints (0.75m threshold)
    while (this.pathIdx < this.path.length - 1) {
      const wp = this.path[this.pathIdx];
      const wd = Math.hypot(wp.x - curX, wp.z - curZ);
      if (wd < 0.75) {
        this.pathIdx++;
      } else {
        break;
      }
    }

    // Auto-skip intermediate waypoints if grid line-of-sight to the NEXT waypoint is unobstructed!
    while (this.pathIdx < this.path.length - 1) {
      const nextWp = this.path[this.pathIdx + 1];
      if (pathfinder.hasWorldLineOfSight(curX, curZ, nextWp.x, nextWp.z)) {
        this.pathIdx++;
      } else {
        break;
      }
    }

    // Determine desired heading toward current A* waypoint (fallback direct if path empty)
    let targetX = goalX;
    let targetZ = goalZ;
    if (this.pathIdx < this.path.length) {
      targetX = this.path[this.pathIdx].x;
      targetZ = this.path[this.pathIdx].z;
    }

    let dirX = targetX - curX;
    let dirZ = targetZ - curZ;
    const len = Math.hypot(dirX, dirZ);
    if (len > 0.001) {
      dirX /= len;
      dirZ /= len;
    } else {
      dirX = 0;
      dirZ = 0;
    }

    // Deadlock-Free Boids Separation Force:
    // - Capped strictly at 35% of forward movement speed (0.35 relative to unit dir)
    // - Adds a tiny consistent +0.15 right-hand perpendicular bias when facing another NPC head-on
    let sepX = 0;
    let sepZ = 0;
    const sepRadius = 1.1;
    const sepRadiusSq = sepRadius * sepRadius;
    // Right-hand perpendicular vector relative to forward heading (dirX, dirZ)
    const rightPerpX = -dirZ;
    const rightPerpZ = dirX;

    for (let i = 0; i < neighbors.length; i++) {
      const n = neighbors[i];
      if (n.id === selfId) continue;
      const ox = curX - n.x;
      const oz = curZ - n.z;
      const dSq = ox * ox + oz * oz;
      if (dSq > 0.0001 && dSq < sepRadiusSq) {
        const d = Math.sqrt(dSq);
        const push = (sepRadius - d) / sepRadius;
        const invD = 1 / d;
        const awayX = ox * invD;
        const awayZ = oz * invD;
        const weight = push * 0.45;
        sepX += awayX * weight;
        sepZ += awayZ * weight;

        // Head-on pedestrian check: neighbor is roughly ahead (-away · dir > 0.25)
        const aheadDot = -(awayX * dirX + awayZ * dirZ);
        if (aheadDot > 0.25) {
          const bias = 0.15 * push;
          sepX += rightPerpX * bias;
          sepZ += rightPerpZ * bias;
        }
      }
    }

    // Hard cap separation push at 35% of movement speed so NPCs NEVER stall or spin in deadlock!
    const sepMag = Math.hypot(sepX, sepZ);
    if (sepMag > 0.35) {
      const clampScale = 0.35 / sepMag;
      sepX *= clampScale;
      sepZ *= clampScale;
    }

    let steerX = dirX + sepX;
    let steerZ = dirZ + sepZ;
    const steerLen = Math.hypot(steerX, steerZ);
    if (steerLen > 0.001) {
      steerX /= steerLen;
      steerZ /= steerLen;
    }

    outVel.x = steerX * speed;
    outVel.z = steerZ * speed;
    return 'moving';
  }
}

/**
 * Rotation Deadzone helper: ONLY rotates an NPC's body yaw toward its actual horizontal
 * movement vector when actual horizontal speed > 0.2 m/s (eliminates all jitter/spinning!).
 */
export function rotateNpcWithDeadzone(
  currentRotY: number,
  actualDx: number,
  actualDz: number,
  dt: number,
  turnRate = 8.5,
): number {
  if (dt <= 0.0001) return currentRotY;
  const actualSpeed = Math.hypot(actualDx, actualDz) / dt;
  if (actualSpeed <= 0.2) {
    return currentRotY;
  }
  const desiredRot = Math.atan2(actualDx, actualDz);
  let diff = desiredRot - currentRotY;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return currentRotY + diff * (1 - Math.exp(-turnRate * dt));
}
