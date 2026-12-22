const plane = {
  asset: {
    generator: "Khronos glTF Blender I/O v1.7.33",
    version: "2.0",
  },
  scene: 0,
  scenes: [
    {
      name: "Scene",
      nodes: [1],
    },
  ],
  nodes: [
    {
      mesh: 0,
      name: "Mesh",
    },
    {
      children: [0],
      name: "Node_0",
      rotation: [-0.5, 0.5, 0.5, 0.5],
    },
  ],
  materials: [
    {
      alphaMode: "BLEND",
      doubleSided: false,
      name: "FrontTexture",
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, 1],
        baseColorTexture: { index: 0 },
        metallicFactor: 0,
      },
    },
    {
      alphaMode: "OPAQUE",
      doubleSided: true,
      name: "BackBlack",
      pbrMetallicRoughness: {
        baseColorFactor: [0, 0, 0, 1],
        metallicFactor: 0,
      },
    },
  ],
  meshes: [
    {
      name: "Mesh",
      primitives: [
        {
          attributes: {
            POSITION: 0,
            NORMAL: 1,
            TEXCOORD_0: 2,
          },
          indices: 3,
          material: 0,
        },
        {
          attributes: {
            POSITION: 0,
            NORMAL: 1,
            TEXCOORD_0: 2,
          },
          indices: 3,
          material: 1,
        },
      ],
    },
  ],
  textures: [
    {
      sampler: 0,
      source: 0,
    },
  ],
  images: [
    {
      uri: "",
    },
  ],
  accessors: [
    {
      bufferView: 0,
      componentType: 5126,
      count: 4,
      max: [0.5, 0.5, 0],
      min: [-0.5, -0.5, 0],
      type: "VEC3",
    },
    {
      bufferView: 1,
      componentType: 5126,
      count: 4,
      type: "VEC3",
    },
    {
      bufferView: 2,
      componentType: 5126,
      count: 4,
      type: "VEC2",
    },
    {
      bufferView: 3,
      componentType: 5123,
      count: 6,
      type: "SCALAR",
    },
  ],
  bufferViews: [
    {
      buffer: 0,
      byteLength: 48,
      byteOffset: 0,
    },
    {
      buffer: 0,
      byteLength: 48,
      byteOffset: 48,
    },
    {
      buffer: 0,
      byteLength: 32,
      byteOffset: 96,
    },
    {
      buffer: 0,
      byteLength: 12,
      byteOffset: 128,
    },
  ],
  samplers: [
    {
      magFilter: 9729,
      minFilter: 9987,
      wrapS: 33648, // MIRRORED_REPEAT
      wrapT: 33648, // MIRRORED_REPEAT
    },
  ],
  buffers: [
    {
      byteLength: 140,
      uri: "data:application/octet-stream;base64,AAAAPwAAAAAAAAA/AAAAvwAAAAAAAAA/AAAAPwAAAAAAAAC/AAAAvwAAAAAAAAC/AAAAAAAAgL8AAACAAAAAAAAAgL8AAACAAAAAAAAAgL8AAACAAAAAAAAAgL8AAACAAABAQAAAAAAAAIBAAAAAAAAAQEAAAIA/AACAQAAAgD8AAAEAAgADAAIAAQA=",
    },
  ],
};

export default {
  plane,
};
