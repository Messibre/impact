/** Independent public website that shows the record. It needs the certificate ID, not the transaction. */
export const recordUrl = (certificateId: string) => `https://sepolia.easscan.org/attestation/view/${certificateId}`;
export const transactionUrl = (txHash: string) => `https://sepolia.etherscan.io/tx/${txHash}`;
export const signerUrl = (address: string) => `https://sepolia.etherscan.io/address/${address}`;
