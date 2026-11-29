import { useState } from 'react';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { deleteField } from 'firebase/firestore';
import { useWorkforceStore } from '../../store/workforceStore';
import { storage } from '../../lib/firebase';
import { WorkforceType, Workforce, PayBasis } from '../../types';
import { useWorkforceCategoryStore } from '../../store/workforceCategoryStore';
import { Loader2, Upload, ExternalLink, X } from 'lucide-react';
import { format } from 'date-fns';
import { SheetFrame } from '../../ui/SheetFrame';

interface Props {
  onClose: () => void;
  /** When provided the modal edits this person instead of creating a new one. */
  workerToEdit?: Workforce | null;
}

const ID_PROOF_TYPES: NonNullable<Workforce['idProofType']>[] = ['Aadhaar', 'PAN', 'Voter ID', 'Driving Licence', 'Other'];

export function WorkforceModal({ onClose, workerToEdit }: Props) {
  const { createWorkforce, updateWorkforce, loading, workforce } = useWorkforceStore();
  const { categories, addCategory } = useWorkforceCategoryStore();
  const isEdit = !!workerToEdit;

  const [name, setName] = useState(workerToEdit?.name || '');
  const [phone, setPhone] = useState(workerToEdit?.phone || '');
  const [address, setAddress] = useState(workerToEdit?.address || '');
  const [type, setType] = useState<WorkforceType>(workerToEdit?.type || 'Coolie');
  // Kept, not edited: older people were saved with free text here. It still shows
  // on their card until someone picks a proper category for them.
  const [trade] = useState(workerToEdit?.trade || '');
  const [categoryId, setCategoryId] = useState(workerToEdit?.categoryId || '');
  const [newCategory, setNewCategory] = useState('');
  const [worksUnderId, setWorksUnderId] = useState(workerToEdit?.worksUnderId || '');
  const [payBasis, setPayBasis] = useState<PayBasis>(workerToEdit?.payBasis || 'daily');
  const [contractAmount, setContractAmount] = useState<number | ''>(workerToEdit?.contractAmount ?? '');
  const [monthlySalary, setMonthlySalary] = useState<number | ''>(workerToEdit?.monthlySalary ?? '');
  const [dailyWage, setDailyWage] = useState<number | ''>(workerToEdit?.dailyWage ?? '');
  const [notes, setNotes] = useState(workerToEdit?.notes || '');
  const [isActive, setIsActive] = useState(workerToEdit?.isActive ?? true);
  const [joinedOn, setJoinedOn] = useState(
    workerToEdit?.joinedOn ? format(workerToEdit.joinedOn, 'yyyy-MM-dd') : ''
  );

  const [idProofType, setIdProofType] = useState<Workforce['idProofType'] | ''>(workerToEdit?.idProofType || '');
  const [idProofNumber, setIdProofNumber] = useState(workerToEdit?.idProofNumber || '');
  const [idProofUrl] = useState(workerToEdit?.idProofUrl || '');
  const [idFile, setIdFile] = useState<File | null>(null);

  const [bankAccountName, setBankAccountName] = useState(workerToEdit?.bankAccountName || '');
  const [bankAccountNumber, setBankAccountNumber] = useState(workerToEdit?.bankAccountNumber || '');
  const [bankIfsc, setBankIfsc] = useState(workerToEdit?.bankIfsc || '');
  const [upiId, setUpiId] = useState(workerToEdit?.upiId || '');

  const [uploading, setUploading] = useState(false);

  const paidDaily = type === 'Coolie' || type === 'Site Staff';
  const paidMonthly = type === 'Permanent Employee' || type === 'Site Staff';

  // Who can come under a head: the men who turn up WITH a mason or a
  // subcontractor. A permanent employee or office person never does.
  const canHaveHead = type === 'Coolie' || type === 'Subcontractor' || type === 'Contractor';
  // Anyone can be a head except this person himself - otherwise a man ends up
  // working under himself and the team totals loop.
  const possibleHeads = workforce.filter(
    (w) => w.isActive && w.id !== workerToEdit?.id && w.type !== 'Permanent Employee',
  );
  // A contractor given a job price is not counted by days; a painter counted
  // daily is. Both exist in the same business, so the person says which.
  const showsContract = payBasis === 'contract';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // A phone number is NOT required. Half the men on a site do not have one, and
    // a mason who turns up tomorrow cannot be added at all if the form insists.
    // (Ashwath, 28 Sep 2026.)
    if (!name.trim()) return alert('Enter the name');
    if (!categoryId && !newCategory.trim() && !trade) {
      return alert('Choose the line of work (mason, electrician, painter…) or add a new one.');
    }

    try {
      setUploading(true);

      // Upload the ID photo first, so a failed upload doesn't leave a record
      // pointing at a file that isn't there.
      let finalIdUrl = idProofUrl;
      if (idFile) {
        const safeName = idFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const storageRef = ref(storage, `workforce/${workerToEdit?.id || name.replace(/\s+/g, '_')}/id_${Date.now()}_${safeName}`);
        await uploadBytes(storageRef, idFile);
        finalIdUrl = await getDownloadURL(storageRef);
      }

      // A brand-new category typed into the box is created first, so the person is
      // saved with a LINK to it rather than the words - otherwise "Painter" and
      // "painter" become two categories and the weekly report by category splits
      // in two.
      let finalCategoryId = categoryId;
      if (!finalCategoryId && newCategory.trim()) {
        finalCategoryId = await addCategory(newCategory);
      }

      const payload: any = {
        name,
        phone,
        address,
        type,
        trade,
        categoryId: finalCategoryId || undefined,
        // Only a person who comes WITH someone has a head. Clearing the box
        // ("") must erase the link, not leave the old one behind.
        worksUnderId: canHaveHead ? (worksUnderId || undefined) : undefined,
        payBasis,
        contractAmount: payBasis === 'contract' && contractAmount ? Number(contractAmount) : undefined,
        isActive,
        notes,
        monthlySalary: paidMonthly && monthlySalary ? Number(monthlySalary) : undefined,
        dailyWage: paidDaily && dailyWage ? Number(dailyWage) : undefined,
        idProofType: idProofType || undefined,
        idProofNumber: idProofNumber || undefined,
        idProofUrl: finalIdUrl || undefined,
        bankAccountName: bankAccountName || undefined,
        bankAccountNumber: bankAccountNumber || undefined,
        bankIfsc: bankIfsc || undefined,
        upiId: upiId || undefined,
        joinedOn: joinedOn ? new Date(joinedOn).getTime() : undefined,
      };

      // Firestore rejects undefined outright. On a NEW person, just leave it out. On an
      // EDIT, a box that was emptied must REMOVE the old value: leaving the key out of the
      // update kept it, so clearing his head, his daily wage or his bank details looked
      // saved and was not (checklist B19 - found in Green Valley 15 Nov 2026, ported 22 Nov).
      Object.keys(payload).forEach(k => {
        if (payload[k] !== undefined) return;
        if (isEdit && workerToEdit && (workerToEdit as any)[k] !== undefined) payload[k] = deleteField();
        else delete payload[k];
      });

      if (isEdit && workerToEdit) {
        await updateWorkforce(workerToEdit.id, payload);
      } else {
        await createWorkforce(payload);
      }
      onClose();
    } catch (error: any) {
      console.error(error);
      alert(`Failed to ${isEdit ? 'save changes' : 'add workforce member'}: ${error.message}`);
    } finally {
      setUploading(false);
    }
  };

  const label = 'block text-sm font-medium text-gray-700';
  const field = 'mt-1 block w-full border border-gray-300 rounded p-2';
  const busy = loading || uploading;

  return (
    <SheetFrame size="lg" panelClassName="p-4 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold">{isEdit ? `Edit ${workerToEdit!.name}` : 'Add Staff / Contractor'}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className={label}>Full Name</label>
            <input type="text" required value={name} onChange={e => setName(e.target.value)} className={field} placeholder="e.g. Ramesh" />
          </div>
          <div>
            <label className={label}>Phone Number <span className="font-normal text-gray-400">(optional)</span></label>
            <input type="text" value={phone} onChange={e => setPhone(e.target.value)} className={field} placeholder="leave blank if he has no number" />
          </div>
          <div>
            <label className={label}>Type</label>
            <select value={type} onChange={e => setType(e.target.value as WorkforceType)} className={field}>
              <option value="Coolie">Coolie</option>
              <option value="Site Staff">Site Staff</option>
              <option value="Permanent Employee">Permanent Employee</option>
              <option value="Contractor">Contractor</option>
              <option value="Subcontractor">Subcontractor</option>
            </select>
            <p className="mt-1 text-xs text-gray-500">
              <strong>Coolie</strong> — paid per day worked. <strong>Site Staff</strong> — regular site person on a monthly salary, e.g. a supervisor.
            </p>
          </div>
          <div>
            <label className={label}>Line of work</label>
            <select value={categoryId} onChange={e => { setCategoryId(e.target.value); if (e.target.value) setNewCategory(''); }} className={field}>
              <option value="">— choose —</option>
              {categories.filter(c => c.isActive || c.id === categoryId).map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            {!categoryId && (
              <div className="mt-2">
                <input
                  type="text"
                  value={newCategory}
                  onChange={e => setNewCategory(e.target.value)}
                  className={field}
                  placeholder="or type a new one — e.g. Centring, Tiles, Plumbing"
                />
                <p className="mt-1 text-xs text-gray-500">
                  It is added to the list, so the next man can just be picked from it.
                </p>
              </div>
            )}
            {trade && !categoryId && (
              <p className="mt-1 text-xs text-gray-500">Previously recorded as “{trade}”.</p>
            )}
          </div>

          {canHaveHead && (
            <div>
              <label className={label}>Comes under (optional)</label>
              <select value={worksUnderId} onChange={e => setWorksUnderId(e.target.value)} className={field}>
                <option value="">— works on his own —</option>
                {possibleHeads.map(w => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
              <p className="mt-1 text-xs text-gray-500">
                The head he turns up with. His days are still counted on his own name — the
                week's money for the whole team is handed to the head.
              </p>
            </div>
          )}

          <div>
            <label className={label}>How he is paid</label>
            <div className="mt-1 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPayBasis('daily')}
                className={`border rounded p-2 text-sm ${payBasis === 'daily' ? 'border-navy-600 bg-navy-50 font-semibold text-navy-800' : 'border-gray-300 text-gray-700'}`}
              >
                Per day worked
              </button>
              <button
                type="button"
                onClick={() => setPayBasis('contract')}
                className={`border rounded p-2 text-sm ${payBasis === 'contract' ? 'border-navy-600 bg-navy-50 font-semibold text-navy-800' : 'border-gray-300 text-gray-700'}`}
              >
                Agreed amount for the job
              </button>
            </div>
            <p className="mt-1 text-xs text-gray-500">
              Per day = counted from attendance, like the painting team. Agreed amount = one
              price for the whole job, paid in parts.
            </p>
          </div>

          {showsContract && (
            <div>
              <label className={label}>Agreed amount for the job (₹)</label>
              <input type="number" value={contractAmount} onChange={e => setContractAmount(e.target.value ? Number(e.target.value) : '')} className={field} placeholder="e.g. 85000" />
            </div>
          )}
          <div>
            <label className={label}>Address (Optional)</label>
            <textarea value={address} onChange={e => setAddress(e.target.value)} className={field} rows={2} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={label}>Joined On (Optional)</label>
              <input type="date" value={joinedOn} onChange={e => setJoinedOn(e.target.value)} className={field} />
            </div>
            <div>
              <label className={label}>Status</label>
              <select value={isActive ? 'active' : 'inactive'} onChange={e => setIsActive(e.target.value === 'active')} className={field}>
                <option value="active">Currently working</option>
                <option value="inactive">No longer working</option>
              </select>
            </div>
          </div>

          {paidMonthly && (
            <div>
              <label className={label}>Monthly Salary (₹) (Optional)</label>
              <input type="number" value={monthlySalary} onChange={e => setMonthlySalary(e.target.value ? Number(e.target.value) : '')} className={field} placeholder="Current monthly salary" />
            </div>
          )}

          {paidDaily && (
            <div>
              <label className={label}>Usual Daily Wage (₹) (Optional)</label>
              <input type="number" value={dailyWage} onChange={e => setDailyWage(e.target.value ? Number(e.target.value) : '')} className={field} placeholder="e.g. 1200" />
              <p className="mt-1 text-xs text-gray-500">
                Used to pre-fill each day's amount. The actual amount can be changed per day when marking attendance.
              </p>
            </div>
          )}

          {/* ---- Identity ---- */}
          <fieldset className="border border-gray-200 rounded-md p-3">
            <legend className="text-xs font-semibold text-gray-500 uppercase tracking-wide px-1">ID Proof</legend>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-600">Type</label>
                <select value={idProofType} onChange={e => setIdProofType(e.target.value as any)} className="mt-1 block w-full border border-gray-300 rounded p-2 text-sm">
                  <option value="">-- None --</option>
                  {ID_PROOF_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600">Number</label>
                <input value={idProofNumber} onChange={e => setIdProofNumber(e.target.value)} className="mt-1 block w-full border border-gray-300 rounded p-2 text-sm" />
              </div>
            </div>
            <div className="mt-3">
              <label className="block text-xs font-medium text-gray-600 mb-1">Photo of document (Optional)</label>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-gray-300 rounded-md text-sm text-gray-700 hover:bg-gray-50 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {idFile ? 'Change file' : 'Choose file'}
                  <input type="file" accept="image/*,.pdf" className="hidden" onChange={e => setIdFile(e.target.files?.[0] || null)} />
                </label>
                {idFile && <span className="text-xs text-gray-600 truncate max-w-[160px]">{idFile.name}</span>}
                {!idFile && idProofUrl && (
                  <a href={idProofUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-navy-600 hover:underline">
                    <ExternalLink className="w-3 h-3" /> View uploaded
                  </a>
                )}
              </div>
            </div>
          </fieldset>

          {/* ---- Payment details ---- */}
          <fieldset className="border border-gray-200 rounded-md p-3">
            <legend className="text-xs font-semibold text-gray-500 uppercase tracking-wide px-1">Bank / UPI</legend>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-600">UPI ID</label>
                <input value={upiId} onChange={e => setUpiId(e.target.value)} className="mt-1 block w-full border border-gray-300 rounded p-2 text-sm" placeholder="name@bank" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600">Account Holder</label>
                  <input value={bankAccountName} onChange={e => setBankAccountName(e.target.value)} className="mt-1 block w-full border border-gray-300 rounded p-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600">IFSC</label>
                  <input value={bankIfsc} onChange={e => setBankIfsc(e.target.value.toUpperCase())} className="mt-1 block w-full border border-gray-300 rounded p-2 text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600">Account Number</label>
                <input value={bankAccountNumber} onChange={e => setBankAccountNumber(e.target.value)} className="mt-1 block w-full border border-gray-300 rounded p-2 text-sm" />
              </div>
            </div>
          </fieldset>

          <div>
            <label className={label}>Notes (Optional)</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} className={field} rows={2} />
          </div>

          <div className="flex justify-end space-x-3 mt-6">
            <button type="button" onClick={onClose} className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={busy} className="px-4 py-2 bg-navy-600 text-white rounded hover:bg-navy-700 disabled:opacity-50 inline-flex items-center gap-2">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {busy ? (uploading && idFile ? 'Uploading…' : 'Saving…') : isEdit ? 'Save Changes' : 'Add Member'}
            </button>
          </div>
        </form>
    </SheetFrame>
  );
}
