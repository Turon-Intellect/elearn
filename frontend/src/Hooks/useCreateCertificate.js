import { useMutation, useQueryClient } from "@tanstack/react-query";

import CertificatesService from "../services/Certificates.service";

export const useCreateCertificate = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload) => {
      const response = await CertificatesService.createCertificate(payload);
      return response.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["getCertificates"],
      });
    },
  });
};
