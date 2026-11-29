import { useEffect } from 'react';
import { useFinanceStore } from '../store/financeStore';
import { useProjectStore } from '../store/projectStore';
import { IndianRupee, MapPin, Briefcase, FileText, Bell, AlertCircle, Clock, CheckCircle, CalendarDays, ShoppingCart, Users, UserPlus } from 'lucide-react';
// DEMO: the leads tile and the sales quick links (only the demo has leads and quotations).
import { useLeadStore } from '../store/leadStore';
import { Link } from 'react-router-dom';
import { useNotificationStore } from '../store/notificationStore';
import { PageTitle } from '../ui';

export function Dashboard() {
  const { payments, loading: financeLoading, subscribeFinance } = useFinanceStore();
  const { projects, loading: projLoading, subscribeProjects } = useProjectStore();
  const { notifications, loading: notifLoading, subscribeNotifications } = useNotificationStore();
  const { leads, loading: leadsLoading, subscribe: subscribeLeads } = useLeadStore();

  useEffect(() => {
    const unsubFinance = subscribeFinance();
    const unsubProj = subscribeProjects();
    const unsubNotif = subscribeNotifications();
    const unsubLeads = subscribeLeads();
    return () => {
      unsubFinance();
      unsubProj();
      unsubNotif();
      unsubLeads();
    };
  }, [subscribeFinance, subscribeProjects, subscribeNotifications, subscribeLeads]);

  if (financeLoading || projLoading || notifLoading || leadsLoading) return <><PageTitle title="Overview" backTo="/" /><div className="p-8 text-muted">Loading dashboard...</div></>;

  const activeSites = projects.filter(p => p.status === 'In Progress').length;
  const newLeads = leads.filter(l => l.status === 'New' || l.status === 'Contacted').length;

  const contractedValue = projects.reduce((acc, p) => acc + (p.agreedValue || 0), 0);
  const collected = payments.reduce((acc, p) => acc + (p.amount || 0), 0);
  const pending = contractedValue - collected;

  const dashboardAlerts = notifications.filter(n => !n.isRead).slice(0, 5); // top 5 unread

  return (
    <div className="space-y-6">
      {/* Home's "Overview" icon opens this - the dashboard as it always was (26 Nov 2026). */}
      <PageTitle title="Overview" subtitle="Dashboard" backTo="/" />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* DEMO: each figure opens the records it is made of ("where did that come from"). */}
        <Link to="/finance/breakdown/collected" className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center hover:shadow-md transition-shadow" data-testid="overview-money-in">
          <div className="p-4 bg-green-50 text-green-600 rounded-full mr-4"><IndianRupee className="w-6 h-6" /></div>
          <div>
            <p className="text-sm font-medium text-gray-500">Money In (Income)</p>
            <h3 className="text-2xl font-bold text-gray-900">₹{collected.toLocaleString('en-IN')}</h3>
          </div>
        </Link>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center">
          <div className="p-4 bg-orange-50 text-orange-600 rounded-full mr-4"><FileText className="w-6 h-6" /></div>
          <div>
            <p className="text-sm font-medium text-gray-500">Pending From Customers</p>
            <h3 className="text-2xl font-bold text-gray-900">₹{pending.toLocaleString('en-IN')}</h3>
          </div>
        </div>

        <Link to="/settlements" className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center hover:shadow-md transition-shadow">
          <div className="p-4 bg-red-50 text-red-600 rounded-full mr-4"><CalendarDays className="w-6 h-6" /></div>
          <div>
            <p className="text-sm font-medium text-gray-500">Saturday — what we owe</p>
            <h3 className="text-lg font-bold text-gray-900">Open the settle-up</h3>
          </div>
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Link to="/leads" className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center hover:shadow-md transition-shadow" data-testid="overview-new-leads">
          <div className="p-4 bg-indigo-50 text-indigo-600 rounded-full mr-4"><Users className="w-6 h-6" /></div>
          <div>
            <p className="text-sm font-medium text-gray-500">New Leads</p>
            <h3 className="text-2xl font-bold text-gray-900">{newLeads}</h3>
          </div>
        </Link>

        <Link to="/projects" className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center hover:shadow-md transition-shadow">
          <div className="p-4 bg-purple-50 text-purple-600 rounded-full mr-4"><MapPin className="w-6 h-6" /></div>
          <div>
            <p className="text-sm font-medium text-gray-500">Active Sites</p>
            <h3 className="text-2xl font-bold text-gray-900">{activeSites}</h3>
          </div>
        </Link>

        <Link to="/finance/breakdown/contracted" className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center hover:shadow-md transition-shadow" data-testid="overview-contract-value">
          <div className="p-4 bg-navy-50 text-navy-600 rounded-full mr-4"><Briefcase className="w-6 h-6" /></div>
          <div>
            <p className="text-sm font-medium text-gray-500">Overall Contract Value</p>
            <h3 className="text-2xl font-bold text-gray-900">₹{contractedValue.toLocaleString('en-IN')}</h3>
          </div>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
          <h3 className="font-semibold text-gray-900 mb-4">Quick Actions</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Link to="/leads" className="p-4 border rounded-lg hover:bg-indigo-50 hover:border-indigo-200 transition-colors flex items-center justify-center gap-2 text-indigo-700 font-medium"><UserPlus className="w-4 h-4" /> Add New Lead</Link>
            <Link to="/quotations/new" className="p-4 border rounded-lg hover:bg-green-50 hover:border-green-200 transition-colors flex items-center justify-center gap-2 text-green-700 font-medium"><FileText className="w-4 h-4" /> Create Quotation</Link>
            <Link to="/finance" className="p-4 border rounded-lg hover:bg-red-50 hover:border-red-200 transition-colors flex items-center justify-center gap-2 text-red-700 font-medium"><IndianRupee className="w-4 h-4" /> Record Expense</Link>
            <Link to="/purchases" className="p-4 border rounded-lg hover:bg-navy-50 hover:border-navy-200 transition-colors flex items-center justify-center gap-2 text-navy-700 font-medium"><ShoppingCart className="w-4 h-4" /> Add Purchase</Link>
            <Link to="/finance" className="p-4 border rounded-lg hover:bg-green-50 hover:border-green-200 transition-colors flex items-center justify-center gap-2 text-green-700 font-medium"><IndianRupee className="w-4 h-4" /> Record Income</Link>
            <Link to="/settlements" className="p-4 border rounded-lg hover:bg-indigo-50 hover:border-indigo-200 transition-colors flex items-center justify-center gap-2 text-indigo-700 font-medium"><CalendarDays className="w-4 h-4" /> Saturday Screen</Link>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow border border-gray-200 p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-gray-900 flex items-center">
              <Bell className="w-5 h-5 mr-2 text-navy-600" />
              Action Needed &amp; Alerts
            </h3>
          </div>

          <div className="flex-1 overflow-y-auto space-y-3">
            {dashboardAlerts.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-gray-500 italic">
                You're all caught up! No pending alerts.
              </div>
            ) : (
              dashboardAlerts.map(alert => (
                <div key={alert.id} className="p-3 bg-navy-50/50 border border-navy-100 rounded-lg flex items-start space-x-3">
                  <div className="mt-0.5">
                    {alert.type === 'Payment Due' && <AlertCircle className="w-4 h-4 text-red-500" />}
                    {alert.type === 'Milestone Completed' && <CheckCircle className="w-4 h-4 text-green-500" />}
                    {alert.type === 'Work Pending' && <Clock className="w-4 h-4 text-orange-500" />}
                    {alert.type === 'System' && <Bell className="w-4 h-4 text-navy-500" />}
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-gray-900">{alert.title}</h4>
                    <p className="text-xs text-gray-600 mt-1">{alert.message}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
