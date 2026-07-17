// Axis-Aligned Bounding Box (AABB) Collision detection for Maker Lab 3D
export const checkAABBCollision = (box1, box2) => {
  return (
    box1.minX <= box2.maxX &&
    box1.maxX >= box2.minX &&
    box1.minY <= box2.maxY &&
    box1.maxY >= box2.minY &&
    box1.minZ <= box2.maxZ &&
    box1.maxZ >= box2.minZ
  );
};

export const isFullyContained = (innerBox, outerBox) => {
  return (
    innerBox.minX >= outerBox.minX &&
    innerBox.maxX <= outerBox.maxX &&
    innerBox.minY >= outerBox.minY &&
    innerBox.maxY <= outerBox.maxY &&
    innerBox.minZ >= outerBox.minZ &&
    innerBox.maxZ <= outerBox.maxZ
  );
};
