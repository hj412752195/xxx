import React, { useEffect } from 'react';
import { manufacturers } from '../data/manufacturersData';

const ImagePreloader: React.FC = () => {
  useEffect(() => {
    const imagesToPreload: string[] = [];

    // Collect all product images
    manufacturers.forEach(manufacturer => {
      manufacturer.products.forEach(product => {
        if (product.image) {
          imagesToPreload.push(product.image);
        }
      });
    });

    // Preload images
    imagesToPreload.forEach(src => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  return null;
};

export default ImagePreloader;
