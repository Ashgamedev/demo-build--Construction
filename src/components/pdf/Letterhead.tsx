import { Text, View, Image } from '@react-pdf/renderer';
import { CompanySettings } from '../../types';
import { commonStyles } from './shared';

interface LetterheadProps {
  settings: CompanySettings;
}

/**
 * Letterhead: the logo sits right beside the company name, and the two are
 * centred on the page as one group, with the address under the name. Sizes
 * and spacing live in shared.ts (letterheadRow / letterheadLogo /
 * companyName / companyAddress).
 */
export function Letterhead({ settings }: LetterheadProps) {
  return (
    <View style={commonStyles.letterheadContainer}>
      <View style={commonStyles.letterheadRow}>
        <Image
          src={settings?.logoUrl || '/images/logo-letterhead.png'}
          style={commonStyles.letterheadLogo}
        />
        <View style={commonStyles.letterheadIdentity}>
          <Text style={commonStyles.companyName}>
            {settings?.name ? settings.name.toUpperCase() : 'THIRAN BUILDERS & DEVELOPERS'}
          </Text>
          <Text style={commonStyles.companyAddress}>{settings?.address || 'Address not set'}</Text>
        </View>
      </View>

      <View style={commonStyles.proprietorRow}>
        <Text>Proprietor: {settings?.proprietor || 'Proprietor Name'}</Text>
        <Text>Mobile: {settings?.mobileNumbers || 'Mobile Numbers'}</Text>
      </View>
    </View>
  );
}
