import { useQuery } from "@tanstack/react-query";
import CertificatesService from "../services/Certificates.service";

export const useGetCertificateTypes = () => {
  return useQuery({
    queryKey: ["getCertificateTypes"],
    queryFn: async () => {
      const response = await CertificatesService.getCertificateTypes();
      return response.data?.json ?? response.data;
    },
  });
};

export const useGetCertificateType = useGetCertificateTypes;
