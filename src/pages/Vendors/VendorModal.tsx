import { useState } from 'react';
import { useVendorStore } from '../../store/vendorStore';
import { Vendor } from '../../types';
import { SheetFrame } from '../../ui/SheetFrame';

interface Props {
  vendorToEdit?: Vendor | null;
  onClose: () => void;
}

/**
 * Add or correct a shop / supplier. The credit period especially matters — it
 * drives the due dates on the Saturday screen — so it has to be fixable.
 */
export function VendorModal({ vendorToEdit, onClose }: Props) {
  const { addVendor, updateVendor } = useVendorStore();
  const isEdit = !!vendorToEdit;

  const [name, setName] = useState(vendorToEdit?.name || '');
  const [phone, setPhone] = useState(vendorToEdit?.phone || '');
  const [category, setCategory] = useState(vendorToEdit?.category || '');
  const [creditDays, setCreditDays] = useState<number | ''>(vendorToEdit?.defaultCreditDays ?? '');
  const [address, setAddress] = useState(vendorToEdit?.address || '');
  const [gstNumber, setGstNumber] = useState(vendorToEdit?.gstNumber || '');
  const [notes, setNotes] = useState(vendorToEdit?.notes || '');
  const [isActive, setIsActive] = useState(vendorToEdit?.isActive ?? true);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return alert('Enter the shop / supplier name');
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim() || undefined,
        category: category.trim() || undefined,
        defaultCreditDays: creditDays === '' ? undefined : Number(creditDays),
        address: address.trim() || undefined,
        gstNumber: gstNumber.trim() || undefined,
        notes: notes.trim() || undefined,
        isActive,
      };
      if (isEdit && vendorToEdit) {
        await updateVendor(vendorToEdit.id, payload);
      } else {
        await addVendor(payload as any);
      }
      onClose();
    } catch (error: any) {
      // verify-ignore: the real error text IS shown - `error.message` is interpolated. Queued: replace the alert with an inline banner.
      alert(`Could not save this shop: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  const field = 'mt-1 block w-full border border-gray-300 rounded p-2 text-sm';

  return (
    <SheetFrame size="md" panelClassName="p-4 sm:p-6">
        <h2 className="text-xl font-bold mb-4">{isEdit ? 'Edit Shop / Supplier' : 'Add Shop / Supplier'}</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium">Name</label>
            <input type="text" required value={name} onChange={e => setName(e.target.value)} className={field} placeholder="e.g. SRK Cements" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium">Phone</label>
              <input type="text" value={phone} onChange={e => setPhone(e.target.value)} className={field} />
            </div>
            <div>
              <label className="block text-sm font-medium">What they supply</label>
              <input type="text" value={category} onChange={e => setCategory(e.target.value)} className={field} placeholder="Cement & steel" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium">Credit period (days)</label>
            <input type="number" min="0" value={creditDays} onChange={e => setCreditDays(e.target.value === '' ? '' : Number(e.target.value))} className={field} placeholder="0 = cash / pay immediately" />
            <p className="text-xs text-gray-500 mt-1">Used to work out when a bill from this shop falls due on the Settlement screen.</p>
          </div>
          <div>
            <label className="block text-sm font-medium">Address (optional)</label>
            <input type="text" value={address} onChange={e => setAddress(e.target.value)} className={field} />
          </div>
          <div>
            <label className="block text-sm font-medium">GST number (optional)</label>
            <input type="text" value={gstNumber} onChange={e => setGstNumber(e.target.value)} className={field} />
          </div>
          <div>
            <label className="block text-sm font-medium">Notes (optional)</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} className={field} rows={2} />
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={isActive} onChange={e => setIsActive(e.target.checked)} className="rounded border-gray-300" />
            Active (uncheck to hide a shop you no longer use)
          </label>

          <div className="flex justify-end space-x-3 mt-6">
            <button type="button" onClick={onClose} className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-navy-600 text-white rounded disabled:opacity-50">
              {saving ? 'Saving…' : isEdit ? 'Save Changes' : 'Add Shop'}
            </button>
          </div>
        </form>
    </SheetFrame>
  );
}
