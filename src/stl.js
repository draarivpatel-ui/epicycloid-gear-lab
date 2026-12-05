(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./mesh'));
  else root.BinarySTL = factory(root.MeshTools);
})(typeof self !== 'undefined' ? self : globalThis, function (meshTools) {
  'use strict';

  function writeAsciiHeader(view, text) {
    for (let i = 0; i < 80; i += 1) view.setUint8(i, 32);
    const clean = String(text || 'epicycloid-gear-lab').replace(/[^\x20-\x7e]/g, ' ').slice(0, 79);
    for (let i = 0; i < clean.length; i += 1) view.setUint8(i, clean.charCodeAt(i));
  }

  function vertex(mesh, index) {
    const o = index * 3;
    return [
      mesh.positions[o],
      mesh.positions[o + 1],
      mesh.positions[o + 2]
    ];
  }

  function normalFor(a, b, c) {
    const n = meshTools.cross(meshTools.sub(b, a), meshTools.sub(c, a));
    const len = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);
    if (!(len > 0)) return [0, 0, 0];
    return [n[0] / len, n[1] / len, n[2] / len];
  }

  function encodeBinarySTL(mesh, solidName) {
    const triangles = Math.floor(mesh.faces.length / 3);
    const byteLength = 84 + triangles * 50;
    const buffer = new ArrayBuffer(byteLength);
    const view = new DataView(buffer);
    writeAsciiHeader(view, solidName || mesh.kind || 'epicycloid gear lab');
    view.setUint32(80, triangles, true);
    let offset = 84;
    for (let f = 0; f < triangles; f += 1) {
      const ia = mesh.faces[f * 3];
      const ib = mesh.faces[f * 3 + 1];
      const ic = mesh.faces[f * 3 + 2];
      const a = vertex(mesh, ia);
      const b = vertex(mesh, ib);
      const c = vertex(mesh, ic);
      const n = normalFor(a, b, c);
      const values = [n, a, b, c];
      for (const v of values) {
        view.setFloat32(offset, v[0], true); offset += 4;
        view.setFloat32(offset, v[1], true); offset += 4;
        view.setFloat32(offset, v[2], true); offset += 4;
      }
      view.setUint16(offset, 0, true);
      offset += 2;
    }
    return buffer;
  }

  function stlByteLength(mesh) {
    return 84 + Math.floor(mesh.faces.length / 3) * 50;
  }

  // Reads a binary STL back into a welded mesh so exported files can be audited directly.
  function decodeBinarySTL(arrayBuffer, solidName) {
    const view = new DataView(arrayBuffer);
    if (arrayBuffer.byteLength < 84) throw new Error('binary STL is shorter than its 84-byte header');
    const triangles = view.getUint32(80, true);
    if (arrayBuffer.byteLength !== 84 + triangles * 50) {
      throw new Error('binary STL length ' + arrayBuffer.byteLength + ' does not match ' + triangles + ' triangles');
    }
    const positions = [];
    const faces = [];
    const vertexMap = new Map();
    function vertex(offset) {
      const x = view.getFloat32(offset, true);
      const y = view.getFloat32(offset + 4, true);
      const z = view.getFloat32(offset + 8, true);
      const key = x + ',' + y + ',' + z;
      const existing = vertexMap.get(key);
      if (existing !== undefined) return existing;
      const index = positions.length / 3;
      positions.push(x, y, z);
      vertexMap.set(key, index);
      return index;
    }
    let offset = 84;
    for (let f = 0; f < triangles; f += 1) {
      const a = vertex(offset + 12);
      const b = vertex(offset + 24);
      const c = vertex(offset + 36);
      faces.push(a, b, c);
      offset += 50;
    }
    const mesh = {
      positions,
      faces,
      vertexCount: positions.length / 3,
      triangleCount: faces.length / 3,
      kind: solidName || 'decoded-binary-stl'
    };
    mesh.volume = Math.abs(meshTools.signedVolume(mesh));
    return mesh;
  }

  return { encodeBinarySTL, stlByteLength, decodeBinarySTL };
});
