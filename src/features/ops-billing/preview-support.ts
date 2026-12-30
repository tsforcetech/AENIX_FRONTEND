import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/http';

/**
 * Backend commits (AENIX main) published before the billing-run preview (`dryRun`, BACKEND-FE-DEC28-
 * OPERATIONS-BILLING-001, b2198f6). Those servers ignore `dryRun` and would create real charges for a
 * "preview", so the Run now dialog stays closed while the server reports one of these commits, or no
 * commit at all. The contract version string did not change with the preview, so the commit is the only
 * reliable signal. Generated from `git rev-list` on AENIX main 38d52f3.
 */
export const PRE_PREVIEW_COMMITS: ReadonlySet<string> = new Set([
  '3b7524c04d37399e6bdb06f7f9833d0afdea21a8',
  'c708f18ad6d56a25eedec555e79f50d1b2d008dd',
  'cc33f3b626288c35f6579aa403451741c3cee8bf',
  '7bf5d982d8ba9e0f63828ef0562ff158ad05b545',
  'e9b1c52a9049205f3cf7e2003170c6e18a432fa6',
  '87671395d5b3a52dcc96ac03e4ca01c77e9280ec',
  'adfa79526e78c08705535d490de17c7d4188d231',
  '4fddab30f2d2be25d587bf46bc9048e5824b9ec7',
  'e3bd4490169e3185e58a5b4fd787c25d735fad00',
  'b31d58f05f1a82908ae6d3a41fe1261342b25aeb',
  '803bfd5c112003a27ff52bbd9293239b15a54ced',
  '63736831c5c298e27dc51b940d9b0575638f77b5',
  '35e9d25562b0921cf5e1ae1e3f2f5799c83f074f',
  '29bc7926fb0df4adca9de4fe66c32b423579d905',
  '57256d4346bcfb7cc828ce4b2c76802cedf6f604',
  '46776b3278c1b435d5b8cafc2d6eeaa28eb0f378',
  'e1c9d4ba3f581a3e7013912176307ae3f9f5bf52',
  '78ae545722c4dd13ce185e8b169810a796ab3b34',
  '05bd0c9a5849ce01c455556964cad5153568ce0f',
  'cfa4c218a7d8963b8f6b920c3e4f62c01edf86c7',
  'bcf572b2f471d049b722b55123c07d933938f327',
  '5d7d4cfc43055762ce4aef7c2b01e79d0dc94186',
  'a21ddf68a15c38ef2b332c0f994c504eaaf5abad',
  '1d4016732834684c197ac9833e93e1163360bb4a',
  '69b5e5207dd7cd3f9e9bb55b0a6acfcea795a6ff',
  '4953f58f4b390ee2ba324142c4104c2085861ed6',
  '0c24664cf83c2f734d8a44541d24d31e6e96e433',
  '69c84c701cdaf13f725d314ff80e488e21dbf48e',
  'a1760fbbbd8741732b59cca1d30eeb4b8a1307ce',
  '6147e8745ae89b93b712c9677901552998b6f50f',
  '872b2616bf2288335afc47da837362581812c6da',
  '598e2f460f7b59ba7e5790e26887205a4868a1e3',
  'b8d9184ca036da952a3993189ac76ed19aa9fe9a',
  '393695f197ce00b1825c13da19af4f736f973c48',
  '84b48147a01478b4f0cd2ec72db26e3c7aa94bf1',
  '56cc8aca30f5b349caa7daf4f5b0d39789684216',
  '361c48aae72100a049f30e93ade164e51a99b97e',
  '4fb42a999227a9c86787679a9341ab2f27bbddfc',
  '5789010765699b72c19d9b565be11e3112095f22',
  '2e4559fc69262dbf19af6662f5b0940dc42ce9ef',
  '8a820b1f1d9180775a4eb18aa8de0996590498a6',
  'a80b06a0795b47f22c2b49748ad34984eac1012b',
  'f305b9c9a6756d51e907f1e95fc45bd5e6aed847',
  '3cf2f111c90fb6c1af0e816b263277b83b5a981f',
  'd52a6e95a2937f6b5411c331299d5b988c88ff45',
  'da2a23f99833d78e10955e13508339eea1fc636b',
  '50716883864223c76596dcfffb00863f1a3c00cf',
  '277f515172d87c269c9a2a35690fdedb2d738b7f',
  '16feac4c568979e195894f99ec9d5d6c74eedc45',
  'df658cf952f7486979aafa147444c6e30e7dfbae',
  'd6c74e60c9ed9cce3269f66a929dc959d781ce3c',
  '755505fd2440d2d2d4337909fa0501a7fdc6aa76',
  '448176d8b24df9930614acae1967832c572edd7f',
  'cf426309291c060a9e3fc554fea74e50b34d2009',
  'ea58a9f96b29a364b319660d2ee3a090bef5f9d5',
  '1f34e38b825fdb6f29915041d1e96324becc7e55',
  'd8cd1b9e4b90b3eddf5f856b4f8f1cfab270fb53',
  'b4bbc144b9354844f3b58cec34733073711d5571',
  'e7f2801a11b34e2271d54649a753ba5062fbb517',
  'b3da20cc9de5b5ac30dbe5c1c21408fa0cdd79c0',
  'bfe1dba1d12a271c9c048939a9bb17e73a8232ab',
  'c4266713392955cdc0224b3ff4e58c5992f7afe4',
  'c83e127f6947875f7f7992bf653150a969be0da7',
  '2fd54d167fbc086937ab985c7097a1d8a368e8cb',
  '6dd68ab4ee69ff8df17ce346de92185a0554ebd8',
  'e9e1b308a0beb2e9bbf68bbc5b3e2b4bc4eae0b9',
  '88af399727d4882561eab28363c81d55dcf5f3e8',
  'dd959c97c14364ad09e8310fe58b862f03c919ce',
  '3d8ad37161fe0a7d9c506bf79f9673b714404b6f',
]);

/** True only when the server names a commit that is known to have the preview. */
export function serverHasPreview(commit: string | null | undefined): boolean {
  const c = (commit ?? '').trim().toLowerCase();
  if (!/^[0-9a-f]{40}$/.test(c)) return false;
  return !PRE_PREVIEW_COMMITS.has(c);
}

/** GET /api/v1/meta/version (anonymous build metadata) → whether billing preview is safe on this server. */
export function usePreviewSupport() {
  const q = useQuery({
    queryKey: ['meta', 'version'],
    retry: false,
    staleTime: 60_000,
    queryFn: ({ signal }) => api.get<{ commit?: string | null }>('/api/v1/meta/version', { signal }),
  });
  return { loading: q.isPending, supported: q.isSuccess && serverHasPreview(q.data?.commit) };
}
