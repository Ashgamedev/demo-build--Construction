import { StyleSheet } from '@react-pdf/renderer';

export const commonStyles = StyleSheet.create({
  page: {
    padding: 40,
    fontFamily: 'Helvetica',
    fontSize: 10,
    color: '#333',
  },
  letterheadContainer: {
    marginBottom: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#f2a33a', // the demo logo's amber - the same rule as the receipt (29 Nov 2026)
    borderBottomStyle: 'solid',
    paddingBottom: 8,
  },
  /** Logo and identity as ONE group, centred on the page together: the logo
   *  sits immediately left of the company name, as tall as the name + address
   *  block, with a fixed gap. It used to be pinned to the page's left edge
   *  while the name was centred, so the two never read as one mark (client
   *  feedback, 2 Oct 2026). The default logo file is cropped tight to the
   *  artwork - the original carried uneven blank margins that made the gap
   *  look different on each side. */
  letterheadRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  letterheadLogo: {
    width: 52,
    height: 48,
    objectFit: 'contain',
    marginRight: 8, // was 12; client asked for it "a little bit closer" (2 Oct 2026)
  },
  letterheadIdentity: {
    flexShrink: 1,
  },
  companyName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#12324f', // the demo logo's navy, as on the receipt and statements (29 Nov 2026)
    textAlign: 'center',
    marginBottom: 3,
  },
  companyAddress: {
    fontSize: 9.5,
    color: '#4b5563',
    textAlign: 'center',
    lineHeight: 1.35,
  },
  proprietorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 10,
    marginTop: 5,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    paddingTop: 5,
  },
  title: {
    fontSize: 14,
    fontWeight: 'bold',
    textAlign: 'center',
    textDecoration: 'underline',
    marginBottom: 15,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    marginTop: 15,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  table: {
    width: 'auto',
    borderStyle: 'solid',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRightWidth: 0,
    borderBottomWidth: 0,
  },
  tableRow: {
    margin: 'auto',
    flexDirection: 'row',
  },
  tableHeader: {
    backgroundColor: '#f9fafb',
    fontWeight: 'bold',
  },
  tableCol: {
    borderStyle: 'solid',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderLeftWidth: 0,
    borderTopWidth: 0,
  },
  tableCell: {
    margin: 5,
    fontSize: 9,
  },
  footer: {
    position: 'absolute',
    bottom: 30,
    left: 40,
    right: 40,
    textAlign: 'center',
    color: 'grey',
    fontSize: 8,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    paddingTop: 10,
  }
});
