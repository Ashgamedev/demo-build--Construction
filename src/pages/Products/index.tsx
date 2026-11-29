import { useEffect, useState } from 'react';
import { PageTitle, BarAction } from '../../ui';
import { useProductStore } from '../../store/productStore';
import { useAuthStore } from '../../store/authStore';
import { Plus, Pencil, Search, Package } from 'lucide-react';
import { Product } from '../../types';
import { ProductModal } from './ProductModal';
import { SiteMaterials } from '../../components/SiteMaterials';
import { STORE_ID, STORE_NAME } from '../../lib/siteMaterials';

/**
 * The product/material catalogue — the things they regularly buy. This is what
 * the purchase form types-ahead against ("ce" → "Cement bag"). NOT stock: no
 * quantities, no balances. The client asked for exactly this and no more.
 */
export function Products() {
  const { products, loading, subscribeProducts } = useProductStore();
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'owner' || user?.role === 'office_staff';
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  useEffect(() => {
    const unsub = subscribeProducts();
    return () => unsub();
  }, [subscribeProducts]);

  const filtered = products.filter(p =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    (p.category || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4 pb-20">
      <PageTitle title="Products" actions={<BarAction icon={Plus} label="Add Product" onClick={() => setShowCreate(true)} />} />
      <p className="text-sm text-muted">The materials you regularly buy. Adding them here makes them auto-suggest when you record a purchase.</p>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
          <input type="text" placeholder="Search products…" value={search} onChange={e => setSearch(e.target.value)} className="pl-10 pr-4 py-2 w-full border border-gray-300 rounded-md focus:ring-navy-500 focus:border-navy-500" />
        </div>
      </div>

      {loading && products.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-lg px-4 py-8 text-center text-gray-400">Loading products…</div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-lg px-4 py-8 text-center text-gray-500">No products yet — add the materials you buy often.</div>
      ) : (
        <div className="space-y-2">
          {filtered.map(p => (
            <div key={p.id} className="bg-white border border-gray-200 rounded-lg p-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Package className="w-4 h-4 text-navy-500 shrink-0" />
                  <span className="font-medium text-gray-900">{p.name}</span>
                  {p.category && <span className="text-xs text-gray-500">· {p.category}</span>}
                  {p.isActive === false && <span className="text-xs px-1.5 py-0.5 rounded bg-gray-100 text-gray-500">inactive</span>}
                </div>
                {p.unit && <div className="text-xs text-gray-500 mt-1">usually bought in: {p.unit}</div>}
              </div>
              {isAdmin && (
                <button onClick={() => setEditing(p)} className="shrink-0 inline-flex items-center gap-1 text-navy-600 hover:text-navy-800 text-sm font-medium">
                  <Pencil className="w-4 h-4" /> Edit
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* THE COMPANY STORE: material bought with no site, and leftover moved in
          from a finished job so it is not counted as wasted there (13 Nov 2026). */}
      <SiteMaterials place={STORE_ID} placeName={STORE_NAME} historyHref="/products/store" />

      {showCreate && <ProductModal onClose={() => setShowCreate(false)} />}
      {editing && <ProductModal productToEdit={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
