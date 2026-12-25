const plain = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();

/** Konfirmasi hapus: nama harus diketik lengkap. Huruf besar dan spasi ganda diabaikan. */
export const matchesDeleteName = (typed: string, name: string) => plain(typed) !== '' && plain(typed) === plain(name);
