import { useQuery } from "@tanstack/react-query";
import CertificatesService from "../services/Certificates.service";

export const useGetCertificates = (params = {}) => {
  const normalizedParams = Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== "",
    ),
  );

  return useQuery({
    queryKey: ["getCertificates", normalizedParams],
    queryFn: async () => {
      const response = await CertificatesService.getCertificates(normalizedParams);
      return response.data?.json ?? response.data;
    },
  });
};
