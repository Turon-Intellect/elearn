import { useQuery } from "@tanstack/react-query";
import CertificatesService from "../services/Certificates.service";

export const useGetCertificateById = (certificateId) => {
  return useQuery({
    queryKey: ["getCertificateById", certificateId],
    enabled: Boolean(certificateId),
    queryFn: async () => {
      const response = await CertificatesService.getCertificateById(certificateId);
      return response.data?.json ?? response.data;
    },
  });
};