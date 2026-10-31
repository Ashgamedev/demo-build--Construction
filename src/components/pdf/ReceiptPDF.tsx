import { Document, Page, Text, View } from '@react-pdf/renderer';
import { PaymentReceipt } from '../../types';
import { Letterhead } from './Letterhead';
import { commonStyles } from './shared';
import { generatedByLine } from '../../lib/companyDefaults';

interface Props {
  receipt: PaymentReceipt;
}

const PURPOSE_LABEL: Record<string, string> = {
  milestone: 'Scheduled instalment',
  advance: 'Advance',
  variation: 'Variation / addition',
  general: 'General collection',
  other: 'Other',
};

export function ReceiptPDF({ receipt }: Props) {
  const { snapshot } = receipt;
  const allocations = snapshot.allocations || [];
  const hasBreakdown = allocations.length > 0;

  return (
    <Document>
      <Page size="A4" style={commonStyles.page}>
        <Letterhead settings={snapshot.companySettings} />

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
          <Text style={{ fontSize: 10 }}>Receipt No: {receipt.receiptNumber}</Text>
          <Text style={{ fontSize: 10 }}>Date: {new Date(snapshot.date).toLocaleDateString('en-IN')}</Text>
        </View>

        <Text style={commonStyles.title}>Payment Receipt</Text>

        <View style={{ marginBottom: 15, gap: 8 }}>
          <Text style={{ fontSize: 11, lineHeight: 1.5 }}>
            Received with thanks from <Text style={{ fontWeight: 'bold' }}>{snapshot.clientName}</Text>
            {' '}the sum of <Text style={{ fontWeight: 'bold' }}>Rs. {snapshot.amountReceived.toLocaleString('en-IN')}/-</Text>
          </Text>
          <Text style={{ fontSize: 11, lineHeight: 1.5 }}>
            Towards project: <Text style={{ fontWeight: 'bold' }}>{snapshot.projectName}</Text>
          </Text>
          <Text style={{ fontSize: 11, lineHeight: 1.5 }}>
            Payment Mode: <Text style={{ fontWeight: 'bold' }}>{snapshot.paymentMode.toUpperCase()}</Text>
          </Text>
        </View>

        {hasBreakdown && (
          <View style={{ marginBottom: 15 }}>
            <Text style={{ fontSize: 10, fontWeight: 'bold', marginBottom: 4 }}>Breakdown</Text>
            <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderColor: '#333', paddingBottom: 3, marginBottom: 3 }}>
              <Text style={{ fontSize: 9, fontWeight: 'bold', flex: 2 }}>Purpose</Text>
              <Text style={{ fontSize: 9, fontWeight: 'bold', flex: 3 }}>Details</Text>
              <Text style={{ fontSize: 9, fontWeight: 'bold', flex: 1.2, textAlign: 'right' }}>Amount</Text>
            </View>
            {allocations.map((a, i) => {
              const purpose = PURPOSE_LABEL[a.purpose] || a.purpose;
              const details = [a.stageName, a.description].filter(Boolean).join(' - ') || '-';
              return (
                <View key={i} style={{ flexDirection: 'row', paddingVertical: 3, borderBottomWidth: 0.5, borderColor: '#ccc' }}>
                  <Text style={{ fontSize: 9, flex: 2 }}>{purpose}</Text>
                  <Text style={{ fontSize: 9, flex: 3 }}>{details}</Text>
                  <Text style={{ fontSize: 9, flex: 1.2, textAlign: 'right' }}>Rs. {a.amount.toLocaleString('en-IN')}</Text>
                </View>
              );
            })}
            <View style={{ flexDirection: 'row', paddingTop: 4, borderTopWidth: 1, borderColor: '#333', marginTop: 2 }}>
              <Text style={{ fontSize: 10, fontWeight: 'bold', flex: 5 }}>Total received</Text>
              <Text style={{ fontSize: 10, fontWeight: 'bold', flex: 1.2, textAlign: 'right' }}>
                Rs. {snapshot.amountReceived.toLocaleString('en-IN')}
              </Text>
            </View>
          </View>
        )}

        <View style={{ marginBottom: 20 }}>
          <Text style={{ fontSize: 11, lineHeight: 1.5 }}>
            Remaining Balance: <Text style={{ fontWeight: 'bold' }}>Rs. {snapshot.remainingBalance.toLocaleString('en-IN')}/-</Text>
          </Text>
        </View>
        
        <View style={{ marginTop: 50, flexDirection: 'row', justifyContent: 'flex-end' }}>
          <View style={{ alignItems: 'center' }}>
            <Text style={{ fontSize: 10, marginBottom: 40 }}>For {snapshot.companySettings.name}</Text>
            <Text style={{ fontSize: 10, borderTopWidth: 1, paddingTop: 5, width: 150, textAlign: 'center' }}>
              Authorized Signatory
            </Text>
          </View>
        </View>
        
        <Text style={commonStyles.footer}>{generatedByLine(snapshot.companySettings?.name)}</Text>
      </Page>
    </Document>
  );
}
