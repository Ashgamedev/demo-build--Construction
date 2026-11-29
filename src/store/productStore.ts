import { create } from 'zustand';
import { collection, doc, onSnapshot, query, orderBy } from 'firebase/firestore';
import { setDocSafe as setDoc, updateDocSafe as updateDoc } from '../lib/firestoreSafe';
import { db } from '../lib/firebase';
import { createdStamp, updatedStamp } from '../lib/audit';
import { Product } from '../types';

/**
 * The saved product/material catalogue used to type-ahead on the purchase form.
 * NOT stock — no quantities. See types.ts:Product.
 */
interface ProductState {
  products: Product[];
  loading: boolean;
  error: string | null;
  subscribeProducts: () => () => void;
  addProduct: (data: Omit<Product, 'id' | 'createdAt' | 'createdBy' | 'updatedAt'>) => Promise<string>;
  updateProduct: (id: string, data: Partial<Product>) => Promise<void>;
  /** Add a product by name if it doesn't already exist (case-insensitive). */
  findOrCreateByName: (name: string, unit?: string) => Promise<Product>;
}

export const useProductStore = create<ProductState>((set, get) => ({
  products: [],
  loading: false,
  error: null,

  subscribeProducts: () => {
    set({ loading: true });
    const q = query(collection(db, 'products'), orderBy('name'));
    return onSnapshot(
      q,
      (snap) => set({ products: snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Product[], loading: false, error: null }),
      (error) => { console.error('Error fetching products:', error); set({ error: error.message, loading: false }); }
    );
  },

  addProduct: async (data) => {
    const ref = doc(collection(db, 'products'));
    await setDoc(ref, { ...data, id: ref.id, ...createdStamp() });
    return ref.id;
  },

  updateProduct: async (id, data) => {
    await updateDoc(doc(db, 'products', id), { ...data, ...updatedStamp() });
  },

  findOrCreateByName: async (name, unit) => {
    const trimmed = name.trim();
    const existing = get().products.find((p) => p.name.trim().toLowerCase() === trimmed.toLowerCase());
    if (existing) return existing;
    const ref = doc(collection(db, 'products'));
    const product: Product = { id: ref.id, name: trimmed, unit: unit || undefined, isActive: true, ...createdStamp() } as Product;
    await setDoc(ref, product);
    return product;
  },
}));
