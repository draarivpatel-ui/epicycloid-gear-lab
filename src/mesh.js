(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MeshTools = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  function vecAt(positions, index) {
    const o = index * 3;
    return [positions[o], positions[o + 1], positions[o + 2]];
  }

  function cross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }

  function sub(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  }

  function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  function signedVolume(mesh) {
    let volume = 0;
    for (let f = 0; f < mesh.faces.length; f += 3) {
      const a = vecAt(mesh.positions, mesh.faces[f]);
      const b = vecAt(mesh.positions, mesh.faces[f + 1]);
      const c = vecAt(mesh.positions, mesh.faces[f + 2]);
      volume += dot(a, cross(b, c)) / 6;
    }
    return volume;
  }

  function triangleAreaSquared(mesh, faceOffset) {
    const a = vecAt(mesh.positions, mesh.faces[faceOffset]);
    const b = vecAt(mesh.positions, mesh.faces[faceOffset + 1]);
    const c = vecAt(mesh.positions, mesh.faces[faceOffset + 2]);
    const n = cross(sub(b, a), sub(c, a));
    return dot(n, n) / 4;
  }

  class MeshBuilder {
    constructor(precision) {
      this.precision = precision || 1e-9;
      this.positions = [];
      this.faces = [];
      this.vertexMap = new Map();
    }

    addVertex(x, y, z) {
      const key = x.toFixed(9) + ',' + y.toFixed(9) + ',' + z.toFixed(9);
      const existing = this.vertexMap.get(key);
      if (existing !== undefined) return existing;
      const index = this.positions.length / 3;
      this.positions.push(x, y, z);
      this.vertexMap.set(key, index);
      return index;
    }

    addTriangle(a, b, c) {
      if (a === b || b === c || c === a) return;
      this.faces.push(a, b, c);
    }

    addQuad(a, b, c, d) {
      this.addTriangle(a, b, c);
      this.addTriangle(a, c, d);
    }

    finish() {
      const mesh = {
        positions: this.positions.slice(),
        faces: this.faces.slice(),
        vertexCount: this.positions.length / 3,
        triangleCount: this.faces.length / 3
      };
      const volume = signedVolume(mesh);
      if (volume < 0) {
        for (let i = 0; i < mesh.faces.length; i += 3) {
          const tmp = mesh.faces[i + 1];
          mesh.faces[i + 1] = mesh.faces[i + 2];
          mesh.faces[i + 2] = tmp;
        }
      }
      mesh.volume = Math.abs(volume);
      return mesh;
    }
  }

  function edgeKey(a, b) {
    return a < b ? a + ':' + b : b + ':' + a;
  }

  function validateMesh(mesh, options) {
    const opts = options || {};
    const minArea = opts.minArea || 1e-12;
    const errors = [];
    const warnings = [];
    const edgeCounts = new Map();
    const oriented = new Map();
    let degenerateTriangles = 0;

    for (let i = 0; i < mesh.positions.length; i += 1) {
      if (!Number.isFinite(mesh.positions[i])) errors.push('non-finite vertex coordinate at flat index ' + i);
    }

    const faceCount = Math.floor(mesh.faces.length / 3);
    for (let f = 0; f < faceCount; f += 1) {
      const o = f * 3;
      const a = mesh.faces[o];
      const b = mesh.faces[o + 1];
      const c = mesh.faces[o + 2];
      if (a === b || b === c || c === a) {
        degenerateTriangles += 1;
      } else if (triangleAreaSquared(mesh, o) < minArea * minArea) {
        degenerateTriangles += 1;
      }
      const edges = [[a, b], [b, c], [c, a]];
      for (const e of edges) {
        const key = edgeKey(e[0], e[1]);
        edgeCounts.set(key, (edgeCounts.get(key) || 0) + 1);
        const dkey = e[0] + '>' + e[1];
        oriented.set(dkey, (oriented.get(dkey) || 0) + 1);
      }
    }
    if (degenerateTriangles) errors.push(degenerateTriangles + ' degenerate triangles');

    let boundaryEdges = 0;
    let nonmanifoldEdges = 0;
    let orientationMismatches = 0;
    for (const entry of edgeCounts.entries()) {
      if (entry[1] === 1) boundaryEdges += 1;
      else if (entry[1] !== 2) nonmanifoldEdges += 1;
      else {
        const parts = entry[0].split(':').map(Number);
        const ab = oriented.get(parts[0] + '>' + parts[1]) || 0;
        const ba = oriented.get(parts[1] + '>' + parts[0]) || 0;
        if (ab !== 1 || ba !== 1) orientationMismatches += 1;
      }
    }
    if (boundaryEdges) errors.push(boundaryEdges + ' boundary edges');
    if (nonmanifoldEdges) errors.push(nonmanifoldEdges + ' non-manifold edge multiplicities');
    if (orientationMismatches) warnings.push(orientationMismatches + ' consistently-welded edges have non-opposite orientations');

    const volume = signedVolume(mesh);
    if (!(volume > 0)) errors.push('signed mesh volume is not positive: ' + volume);

    // Connectedness across shared edges. A printable single-body STL should be one component.
    const parent = new Array(faceCount);
    for (let i = 0; i < faceCount; i += 1) parent[i] = i;
    function find(x) {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
      }
      return x;
    }
    function union(a, b) {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[rb] = ra;
    }
    const firstFaceByEdge = new Map();
    for (let f = 0; f < faceCount; f += 1) {
      const o = f * 3;
      const ids = [mesh.faces[o], mesh.faces[o + 1], mesh.faces[o + 2]];
      for (let k = 0; k < 3; k += 1) {
        const key = edgeKey(ids[k], ids[(k + 1) % 3]);
        if (firstFaceByEdge.has(key)) union(f, firstFaceByEdge.get(key));
        else firstFaceByEdge.set(key, f);
      }
    }
    const components = new Set();
    for (let f = 0; f < faceCount; f += 1) components.add(find(f));
    if (components.size !== 1) errors.push('mesh has ' + components.size + ' disconnected triangle components');

    return {
      pass: errors.length === 0,
      errors,
      warnings,
      stats: {
        vertices: mesh.vertexCount,
        triangles: mesh.triangleCount,
        edges: edgeCounts.size,
        boundaryEdges,
        nonmanifoldEdges,
        orientationMismatches,
        connectedComponents: components.size,
        volume
      }
    };
  }

  // Bed contact and overhang audit for a flat-printed extrusion. A downward face above
  // the bed is an unsupported overhang when it is steeper than 45 degrees from horizontal.
  function printabilityStats(mesh) {
    let zmin = Infinity;
    let zmax = -Infinity;
    for (let i = 2; i < mesh.positions.length; i += 3) {
      if (mesh.positions[i] < zmin) zmin = mesh.positions[i];
      if (mesh.positions[i] > zmax) zmax = mesh.positions[i];
    }
    let bedContactArea = 0;
    let overhangAreaAbove45 = 0;
    let downFacingAreaAboveBed = 0;
    let upFacingArea = 0;
    let sideWallArea = 0;
    let minTriangleArea = Infinity;
    const faceCount = Math.floor(mesh.faces.length / 3);
    for (let f = 0; f < faceCount; f += 1) {
      const o = f * 3;
      const a = vecAt(mesh.positions, mesh.faces[o]);
      const b = vecAt(mesh.positions, mesh.faces[o + 1]);
      const c = vecAt(mesh.positions, mesh.faces[o + 2]);
      const n = cross(sub(b, a), sub(c, a));
      const length = Math.sqrt(dot(n, n));
      if (!(length > 0)) continue;
      const area = length / 2;
      if (area < minTriangleArea) minTriangleArea = area;
      const nz = n[2] / length;
      const faceZmin = Math.min(a[2], b[2], c[2]);
      if (nz < -1e-6) {
        if (faceZmin <= zmin + 1e-6) bedContactArea += area;
        else {
          downFacingAreaAboveBed += area;
          if (nz > -Math.SQRT1_2) overhangAreaAbove45 += area;
        }
      } else if (nz > 1e-6) upFacingArea += area;
      else sideWallArea += area;
    }
    return {
      zmin,
      zmax,
      bedContactArea,
      overhangAreaAbove45,
      downFacingAreaAboveBed,
      upFacingArea,
      sideWallArea,
      minTriangleArea
    };
  }

  // Closed outlines formed by the triangles that lie entirely in the plane z.
  function outlineLoopsAtZ(mesh, z) {
    const tolerance = 1e-6;
    const counts = new Map();
    const endpoints = new Map();
    const faceCount = Math.floor(mesh.faces.length / 3);
    function inPlane(index) {
      return Math.abs(mesh.positions[index * 3 + 2] - z) <= tolerance;
    }
    for (let f = 0; f < faceCount; f += 1) {
      const o = f * 3;
      const ids = [mesh.faces[o], mesh.faces[o + 1], mesh.faces[o + 2]];
      if (!ids.every(inPlane)) continue;
      for (let k = 0; k < 3; k += 1) {
        const a = ids[k];
        const b = ids[(k + 1) % 3];
        const key = a < b ? a + ':' + b : b + ':' + a;
        counts.set(key, (counts.get(key) || 0) + 1);
        endpoints.set(key, [a, b]);
      }
    }
    const next = new Map();
    for (const entry of counts.entries()) {
      if (entry[1] !== 1) continue;
      const ends = endpoints.get(entry[0]);
      if (!next.has(ends[0])) next.set(ends[0], []);
      if (!next.has(ends[1])) next.set(ends[1], []);
      next.get(ends[0]).push(ends[1]);
      next.get(ends[1]).push(ends[0]);
    }
    const visited = new Set();
    const loops = [];
    for (const start of next.keys()) {
      if (visited.has(start)) continue;
      const loop = [];
      let current = start;
      let previous = -1;
      while (current !== -1 && !visited.has(current)) {
        visited.add(current);
        loop.push(current);
        const candidates = next.get(current) || [];
        const following = candidates.find(v => v !== previous);
        previous = current;
        current = following === undefined ? -1 : following;
      }
      loops.push(loop.map(index => vecAt(mesh.positions, index)));
    }
    return loops;
  }

  return { MeshBuilder, signedVolume, validateMesh, printabilityStats, outlineLoopsAtZ, cross, sub, dot };
});
