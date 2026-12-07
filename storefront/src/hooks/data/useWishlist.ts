import { useWishlistStore } from '../../store';

export function useWishlist() {
  const store = useWishlistStore();
  return {
    ...store,
    data: store.items,
  };
}
