import { useState } from 'react';
import { useProductStore } from '../../store/productStore';
import { Product } from '../../types';
import { SheetFrame } from '../../ui/SheetFrame';

interface Props {
  productToEdit?: Product | null;
  onClose: () => void;
}

/** Add or correct a product/material in the catalogue. This is what the purchase
 *  form types-ahead against — no stock, just the name (and a usual unit). */
export function ProductModal({ productToEdit, onClose }: Props) {
  const { addProduct, updateProduct } = useProductStore();
  const isEdit = !!productToEdit;

  const [name, setName] = useState(productToEdit?.name || '');
  const [unit, setUnit] = useState(productToEdit?.unit || '');
  const [category, setCategory] = useState(productToEdit?.category || '');
  const [isActive, setIsActive] = useState(productToEdit?.isActive ?? true);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return alert('Enter the product name');
    setSaving(true);
    try {
      const payload = { name: name.trim(), unit: unit.trim() || undefined, category: category.trim() || undefined, isActive };
      if (isEdit && productToEdit) await updateProduct(productToEdit.id, payload);
      else await addProduct(payload as any);
      onClose();
    } catch (error: any) {
      // verify-ignore: the real error text IS shown - `error.message` is interpolated. Queued: replace the alert with an inline banner.
      alert(`Could not save this product: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  const field = 'mt-1 block w-full border border-gray-300 rounded p-2 text-sm';

  return (
    <SheetFrame size="md" panelClassName="p-4 sm:p-6">
        <h2 className="text-xl font-bold mb-4">{isEdit ? 'Edit Product' : 'Add Product'}</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium">Product name</label>
            <input type="text" required value={name} onChange={e => setName(e.target.value)} className={field} placeholder="e.g. Cement bag" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium">Usual unit</label>
              <input type="text" value={unit} onChange={e => setUnit(e.target.value)} className={field} placeholder="bag, tonne, nos…" />
            </div>
            <div>
              <label className="block text-sm font-medium">Category (optional)</label>
              <input type="text" value={category} onChange={e => setCategory(e.target.value)} className={field} placeholder="Cement, Steel…" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={isActive} onChange={e => setIsActive(e.target.checked)} className="rounded border-gray-300" />
            Active (uncheck to hide a product you no longer buy)
          </label>
          <div className="flex justify-end space-x-3 mt-6">
            <button type="button" onClick={onClose} className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-navy-600 text-white rounded disabled:opacity-50">
              {saving ? 'Saving…' : isEdit ? 'Save Changes' : 'Add Product'}
            </button>
          </div>
        </form>
    </SheetFrame>
  );
}
