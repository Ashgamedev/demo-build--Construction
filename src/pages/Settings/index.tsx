import { useState, useEffect } from 'react';
import { Save, Image as ImageIcon } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useCompanySettingsStore } from '../../store/companySettingsStore';
import { PageTitle, BarAction } from '../../ui';

export function Settings() {
  const { user } = useAuthStore();
  const { settings, fetchSettings, updateSettings } = useCompanySettingsStore();
  
  const [formData, setFormData] = useState<{
    name: string;
    address: string;
    proprietor: string;
    mobileNumbers: string;
    gstNumber: string;
    email: string;
    // DEMO: quotations and agreements are printed with the proprietor's signature.
    signatureUrl: string;
    signQuotationsByDefault?: boolean;
    signAgreementsByDefault?: boolean;
  }>({
    name: '',
    address: '',
    proprietor: '',
    mobileNumbers: '',
    gstNumber: '',
    email: '',
    signatureUrl: '',
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  useEffect(() => {
    if (settings) {
      setFormData({
        name: settings.name || '',
        address: settings.address || '',
        proprietor: settings.proprietor || '',
        mobileNumbers: settings.mobileNumbers || '',
        gstNumber: settings.gstNumber || '',
        email: settings.email || '',
        signatureUrl: settings.signatureUrl || '',
        signQuotationsByDefault: settings.signQuotationsByDefault,
        signAgreementsByDefault: settings.signAgreementsByDefault,
      });
    }
  }, [settings]);

  if (user?.role !== 'owner') {
    return (
      <div className="text-center p-8 text-red-700 bg-red-50 rounded-xl">
        <PageTitle title="Settings" />
        You do not have permission to access Settings.
      </div>
    );
  }

  const handleSave = async () => {
    setLoading(true);
    try {
      // Keep every other stored field: the save replaces the whole profile, so a
      // field this form does not show would otherwise be wiped (found in Green Valley,
      // 15 Nov 2026).
      await updateSettings({ ...(settings || {}), ...formData } as any);
      alert('Settings saved successfully');
    } catch (e: any) {
      alert('Failed to save settings: ' + (e?.message || e));
    } finally {
      setLoading(false);
    }
  };

  const handleSignatureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert('Image size should be less than 2MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) setFormData((f) => ({ ...f, signatureUrl: event.target!.result as string }));
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Save stays in the top bar, in reach however far down the form he is. */}
      <PageTitle
        title="Settings"
        actions={<BarAction icon={Save} label={loading ? 'Saving...' : 'Save Changes'} showLabel="always" onClick={handleSave} disabled={loading} />}
      />

      <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
        <h2 className="text-lg font-medium text-gray-900 border-b pb-2 mb-4">Business Information</h2>
        
        {/* DEMO: the signature upload stays - it prints on quotations and agreements,
            which the demo has (Alpha removed it with its quotations on 16 Sep 2026). */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 max-w-4xl">
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">Company Name</label>
              <input 
                type="text" 
                value={formData.name}
                onChange={e => setFormData({ ...formData, name: e.target.value })}
                className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2" 
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Proprietor Name</label>
              <input 
                type="text" 
                value={formData.proprietor}
                onChange={e => setFormData({ ...formData, proprietor: e.target.value })}
                className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2" 
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Mobile Numbers</label>
              <input 
                type="text" 
                value={formData.mobileNumbers}
                onChange={e => setFormData({ ...formData, mobileNumbers: e.target.value })}
                className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2" 
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">GST Number</label>
              <input
                type="text"
                value={formData.gstNumber}
                onChange={e => setFormData({ ...formData, gstNumber: e.target.value })}
                placeholder="Leave blank if not registered"
                className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
              />
              <p className="mt-1 text-xs text-gray-500">Printed on every receipt you give a customer.</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Email</label>
              <input
                type="email"
                value={formData.email}
                onChange={e => setFormData({ ...formData, email: e.target.value })}
                className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Address</label>
              <textarea 
                value={formData.address}
                onChange={e => setFormData({ ...formData, address: e.target.value })}
                className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2 h-24" 
              />
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Digital Signature</label>
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 flex flex-col items-center justify-center bg-gray-50">
                {formData.signatureUrl ? (
                  <div className="relative w-full flex flex-col items-center gap-2">
                    <img src={formData.signatureUrl} alt="Signature" className="max-h-32 object-contain bg-white border rounded p-2" />
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, signatureUrl: '' })}
                      className="text-sm font-medium text-red-700 hover:underline"
                    >
                      Remove signature
                    </button>
                  </div>
                ) : (
                  <>
                    <ImageIcon className="h-12 w-12 text-gray-400 mb-3" />
                    <p className="text-sm text-gray-500 text-center mb-4">
                      Upload a transparent PNG of the proprietor's signature.
                    </p>
                    <label className="cursor-pointer bg-white py-2 px-4 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 hover:bg-gray-50">
                      <span>Upload Image</span>
                      <input type="file" className="sr-only" accept="image/*" onChange={handleSignatureUpload} />
                    </label>
                  </>
                )}
              </div>
              <p className="text-xs text-gray-500 mt-2">
                Printed on quotations and agreements wherever the signature is switched on.
              </p>
            </div>

            {/* What a NEW document starts as; anything already saved keeps what it was
                saved with, and each document can still be changed on its own. */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">When to print it</label>
              <div className="space-y-2 border border-gray-200 rounded-lg p-3 bg-gray-50">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.signQuotationsByDefault !== false}
                    onChange={e => setFormData({ ...formData, signQuotationsByDefault: e.target.checked })}
                    className="mt-0.5 h-4 w-4 rounded border-gray-300"
                  />
                  <span className="text-sm">
                    <span className="font-medium text-gray-900">Sign new quotations</span>
                    <span className="block text-xs text-gray-500">A quotation is sent as it stands, so this is normally on.</span>
                  </span>
                </label>
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.signAgreementsByDefault === true}
                    onChange={e => setFormData({ ...formData, signAgreementsByDefault: e.target.checked })}
                    className="mt-0.5 h-4 w-4 rounded border-gray-300"
                  />
                  <span className="text-sm">
                    <span className="font-medium text-gray-900">Sign new agreements</span>
                    <span className="block text-xs text-gray-500">
                      Usually off — an agreement is signed in person, not sent already signed.
                    </span>
                  </span>
                </label>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
