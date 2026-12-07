'use client';

import React from 'react';
import { Button, QuantitySelector } from '@dclub/ui';
import { ShoppingCart } from 'lucide-react';
import styles from './AddToCartButton.module.css';
import { contentConfig } from '../config';
import { useCartStore } from '../store';

interface AddToCartButtonProps {
  productId?: string;
  variantId?: string;
  variantSku?: string;
  selectedColor?: string;
  selectedSize?: string;
  stock?: number;
  stockStatus?: string;
  product?: any;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  className?: string;
  onAddToCart?: (qty: number) => void;
}

export function AddToCartButton({
  productId,
  variantId,
  variantSku,
  selectedColor,
  selectedSize,
  stock = 99,
  stockStatus = 'IN_STOCK',
  product,
  size = 'md',
  variant = 'primary',
  className,
  onAddToCart,
}: AddToCartButtonProps) {
  const { items, addItem, updateQuantity, removeItem } = useCartStore();

  // Find if this item is in the cart
  const cartItem = productId || variantId
    ? items.find(
        (item) =>
          (variantId && item.variantId === variantId) ||
          (productId &&
            item.productId === productId &&
            (!variantSku || item.variantSku === variantSku) &&
            (!selectedColor || item.selectedColor === selectedColor) &&
            (!selectedSize || item.selectedSize === selectedSize))
      )
    : undefined;

  const currentQty = cartItem?.quantity || 0;
  const availableStock = stock !== undefined ? stock : 99;
  const isOutOfStock = availableStock <= 0 || stockStatus !== 'IN_STOCK';

  const handleAddClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isOutOfStock && (productId || variantId)) {
      addItem(
        {
          productId: productId || '',
          variantId,
          variantSku,
          selectedColor,
          selectedSize,
          quantity: 1,
        },
        product
      );
      onAddToCart?.(1);
    }
  };

  const handleQuantityChange = (newQuantity: number) => {
    if (!cartItem?.id) return;
    if (newQuantity <= 0) {
      removeItem(cartItem.id);
    } else {
      updateQuantity(cartItem.id, newQuantity);
    }
  };

  const handleWrapperClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div className={`${styles.wrapper} ${className || ''}`} onClick={handleWrapperClick}>
      {currentQty === 0 ? (
        <Button
          size={size}
          variant={variant}
          className={styles.button}
          disabled={isOutOfStock}
          onClick={handleAddClick}
          style={{ height: size === 'lg' ? '48px' : undefined }}
          leftIcon={!isOutOfStock ? <ShoppingCart size={size === 'sm' ? 14 : 18} /> : undefined}
        >
          {isOutOfStock ? (size === 'sm' ? 'Sold Out' : 'Out of Stock') : size === 'sm' ? 'Add' : contentConfig.product.addToCart}
        </Button>
      ) : (
        <QuantitySelector
          value={currentQty}
          onChange={handleQuantityChange}
          min={0}
          max={stock > 0 ? stock : 99}
          size={size}
          className={styles.quantitySelector}
        />
      )}
    </div>
  );
}
