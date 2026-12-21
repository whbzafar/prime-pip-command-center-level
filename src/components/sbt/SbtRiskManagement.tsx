import React from 'react';
import { SBT_RISK_SECTIONS } from '../../data/sbtRisk';
import { SbtNotesView } from './SbtTimeframe';

export const SbtRiskManagement: React.FC = () => (
  <SbtNotesView
    testId="sbt-risk-view"
    tag="RISK MANAGEMENT"
    title="Trade Management and Risk Rules"
    subtitle="Stop loss placement, maximum risk, risk to reward and what to expect. More parts will be added as they are taught."
    sections={SBT_RISK_SECTIONS}
  />
);
